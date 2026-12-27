import { NextRequest, NextResponse } from 'next/server'
import { revalidateTag } from 'next/cache'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { memCache } from '@/lib/mem-cache'
import { s } from '@/lib/serialize'
import { criarColheita, colheitaValida, type CorpoColheita } from '@/lib/colheita-criar'
import { buscarNotasLancadas } from '@/lib/nota-lancamento-db'
import { mensagemNotaRepetida } from '@/lib/nota-lancamento'

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { searchParams } = new URL(req.url)
  const produtoId = searchParams.get('produtoId')
  const produtorId = searchParams.get('produtorId')
  const inicio = searchParams.get('inicio')
  const fim = searchParams.get('fim')

  const cacheKey = `colheita:${produtoId}:${produtorId}:${inicio}:${fim}`
  const colheitas = await memCache.fetch(
    cacheKey,
    () => prisma.colheitaDiaria.findMany({
      where: {
        ...(produtoId && { produtoId }),
        ...(produtorId && { produtorId }),
        ...(inicio && fim && { data: { gte: new Date(inicio), lte: new Date(fim) } }),
      },
      include: {
        produto: true,
        roca: { select: { id: true, nome: true, codigo: true } },
        produtor: { include: { parceiros: true } },
        parceiro: { select: { id: true, nome: true, percentual: true, valorEmba: true } },
        responsavel: { select: { id: true, name: true, role: true } },
      },
      orderBy: { data: 'desc' },
    }),
    30_000
  )
  return NextResponse.json(s(colheitas))
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const corpo: CorpoColheita = await req.json()
  if (!colheitaValida(corpo)) {
    return NextResponse.json({ error: 'Produto e quantidade obrigatórios' }, { status: 400 })
  }

  try {
    // Trava: a mesma nota não pode ser lançada duas vezes (lib/nota-lancamento).
    // Um lançamento com vários produtos/meeiros vai por /api/colheita/lote.
    const [repetida] = await buscarNotasLancadas([corpo.nrDoc])
    if (repetida) {
      return NextResponse.json({ error: mensagemNotaRepetida(repetida), codigo: 'NOTA_REPETIDA' }, { status: 409 })
    }

    const colheita = await criarColheita(corpo, session.userId)

    revalidateTag('lavoura', 'max')
    memCache.invalidate('colheita')
    return NextResponse.json(s(colheita), { status: 201 })
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error('[POST /api/colheita]', msg)
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
