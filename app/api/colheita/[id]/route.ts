import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { s } from '@/lib/serialize'
import { sincronizarEstoqueDaColheita, removerEstoqueDaColheita } from '@/lib/estoque-colheita'
import { buscarNotasLancadas } from '@/lib/nota-lancamento-db'
import { normalizarNota, mensagemNotaRepetida } from '@/lib/nota-lancamento'
import { limparPrecosSemFechamento } from '@/lib/precos-fechamento-db'

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const { aprovado } = await req.json()
  const updated = await prisma.colheitaDiaria.update({ where: { id }, data: { aprovado } })
  return NextResponse.json(s(updated))
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  try {
    // Primeiro a entrada de estoque: apagar a colheita e deixar a caixa no
    // saldo faria o PDV vender o que não existe.
    await removerEstoqueDaColheita(id)
    await prisma.colheitaDiaria.delete({ where: { id } })
    return NextResponse.json({ ok: true })
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await req.json()
  try {
    // Trava da nota repetida, só quando a nota muda. As outras colheitas da
    // mesma nota (mesmo produtor e mesmo dia: outros produtos ou meeiros da
    // nota) não contam como repetição.
    if (body.nrDoc !== undefined) {
      const atual = await prisma.colheitaDiaria.findUnique({
        where: { id },
        select: { nrDoc: true, produtorId: true, data: true },
      })
      if (!atual) return NextResponse.json({ error: 'Lançamento não encontrado' }, { status: 404 })
      if (normalizarNota(body.nrDoc) !== normalizarNota(atual.nrDoc)) {
        const produtorId = body.produtorId !== undefined ? body.produtorId : atual.produtorId
        const dia = (body.data ? new Date(body.data) : atual.data).toISOString().slice(0, 10)
        const [repetida] = await buscarNotasLancadas(
          [body.nrDoc],
          (l) => l.id === id || (l.produtorId === produtorId && l.data === dia),
        )
        if (repetida) {
          return NextResponse.json({ error: mensagemNotaRepetida(repetida), codigo: 'NOTA_REPETIDA' }, { status: 409 })
        }
      }
    }

    // Trocou de produto ou de dono: o preço acertado no fechamento era do outro.
    const antes = await prisma.colheitaDiaria.findUnique({
      where: { id },
      select: { produtoId: true, produtorId: true, parceiroId: true, precoProdutor: true, precoMeeiro: true },
    })
    const mudou = (k: 'produtoId' | 'produtorId' | 'parceiroId') =>
      !!antes && body[k] != null && body[k] !== antes[k]
    const outroLancamento = mudou('produtoId') || mudou('produtorId')

    const updated = await prisma.colheitaDiaria.update({
      where: { id },
      data: {
        data:               body.data ? new Date(body.data) : undefined,
        rocaId:             body.rocaId !== undefined ? body.rocaId : undefined,
        produtoId:          body.produtoId ?? undefined,
        produtorId:         body.produtorId !== undefined ? body.produtorId : undefined,
        parceiroId:         body.parceiroId !== undefined ? body.parceiroId : undefined,
        quantidadeTotal:    body.quantidadeTotal ?? undefined,
        preco:              body.preco ?? undefined,
        percParceiro:       body.percParceiro ?? undefined,
        percDono:           body.percDono ?? undefined,
        quantidadeDono:     body.quantidadeTotal != null ? body.quantidadeTotal * ((body.percDono ?? 60) / 100) : undefined,
        quantidadeParceiro: body.quantidadeTotal != null ? body.quantidadeTotal * ((body.percParceiro ?? 40) / 100) : undefined,
        bandeja:            body.bandeja ?? undefined,
        nrDoc:              body.nrDoc !== undefined ? body.nrDoc : undefined,
        observacao:         body.observacao ?? undefined,
        ...(outroLancamento && { precoProdutor: null }),
        ...((outroLancamento || mudou('parceiroId') || (antes?.parceiroId && body.parceiroId === null)) && { precoMeeiro: null }),
      },
    })
    // Mudou de dia e saiu do fechamento: volta a valer o preço do lançamento.
    if (updated.precoProdutor != null || updated.precoMeeiro != null) {
      await limparPrecosSemFechamento(prisma, { id })
    }

    // Refaz a entrada de estoque com os valores que ficaram gravados — a
    // edição pode ter trocado produto, data ou quantidade.
    await sincronizarEstoqueDaColheita({
      id:              updated.id,
      produtoId:       updated.produtoId,
      quantidadeTotal: updated.quantidadeTotal,
      descarte:        updated.descarte,
      preco:           Number(updated.preco),
      data:            updated.data,
    })

    return NextResponse.json(s(updated))
  } catch (e) {
    return NextResponse.json({ error: String(e) }, { status: 500 })
  }
}
