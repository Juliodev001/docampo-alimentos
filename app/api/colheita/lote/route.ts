import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { getSession } from '@/lib/session'
import { memCache } from '@/lib/mem-cache'
import { s } from '@/lib/serialize'
import { criarColheita, desfazerColheita, colheitaValida, type CorpoColheita } from '@/lib/colheita-criar'
import { buscarNotasLancadas } from '@/lib/nota-lancamento-db'
import { mensagemNotaRepetida } from '@/lib/nota-lancamento'

// Um lançamento inteiro de uma vez: uma colheita por produto × meeiro.
// Todas podem trazer a mesma nota (a nota tem vários produtos), por isso a
// trava da nota repetida é conferida aqui uma vez só, ANTES de gravar qualquer
// uma — assim o lançamento entra inteiro ou não entra.
export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const lista: CorpoColheita[] = Array.isArray(body?.colheitas) ? body.colheitas : []
  if (lista.length === 0 || lista.length > 200 || !lista.every(colheitaValida)) {
    return NextResponse.json({ error: 'Produto e quantidade obrigatórios' }, { status: 400 })
  }

  try {
    const [repetida] = await buscarNotasLancadas(lista.map((c) => c.nrDoc))
    if (repetida) {
      return NextResponse.json({ error: mensagemNotaRepetida(repetida), codigo: 'NOTA_REPETIDA' }, { status: 409 })
    }

    const criadas: Awaited<ReturnType<typeof criarColheita>>[] = []
    try {
      for (const c of lista) criadas.push(await criarColheita(c, session.userId))
    } catch (e) {
      // Falhou no meio: desfaz o que já entrou, para a nota poder ser relançada.
      for (const c of criadas) await desfazerColheita(c.id)
      throw e
    }

    revalidateTag('lavoura', 'max')
    memCache.invalidate('colheita')
    return NextResponse.json(s(criadas), { status: 201 })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[POST /api/colheita/lote]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
