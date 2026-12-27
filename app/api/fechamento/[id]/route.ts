import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { s } from '@/lib/serialize'
import { memCache } from '@/lib/mem-cache'
import { aplicarPrecos, lerPrecosDoCorpo, limparPrecosSemFechamento, ErroPreco } from '@/lib/precos-fechamento-db'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const fechamento = await prisma.fechamentoPagamento.findUnique({
    where: { id },
    include: { produtor: { include: { parceiros: true } }, vales: true },
  })
  if (!fechamento) return NextResponse.json({ error: 'Não encontrado' }, { status: 404 })

  const colheitas = await prisma.colheitaDiaria.findMany({
    where: {
      produtorId: fechamento.produtorId,
      data: { gte: fechamento.dataInicio, lte: fechamento.dataFim },
    },
    include: { produto: true, roca: { select: { nome: true } } },
    orderBy: { data: 'asc' },
  })

  return NextResponse.json(s({ ...fechamento, colheitas }))
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  const body = await req.json()

  let fechamento
  try {
    const precos = lerPrecosDoCorpo(body.precos, ['produtor', 'meeiro'])
    fechamento = await prisma.$transaction(async (tx) => {
      const salvo = await tx.fechamentoPagamento.update({
          where: { id },
          data: {
            ...(body.status && { status: body.status }),
            ...(body.dataInicio && { dataInicio: new Date(body.dataInicio) }),
            ...(body.dataFim && { dataFim: new Date(body.dataFim) }),
            ...(body.dataPagamento && { dataPagamento: new Date(body.dataPagamento) }),
            ...(body.valorBruto !== undefined && { valorBruto: body.valorBruto !== '' ? body.valorBruto : null }),
            ...(body.valorPago !== undefined && { valorPago: body.valorPago !== '' ? body.valorPago : null }),
            ...(body.combustivel !== undefined && { combustivel: body.combustivel }),
            ...(body.bandejaEmbalagem !== undefined && { bandejaEmbalagem: body.bandejaEmbalagem }),
            ...(body.valesDinheiro !== undefined && { valesDinheiro: body.valesDinheiro }),
            ...(body.creditos !== undefined && { creditos: body.creditos }),
            ...(body.debitosAnteriores !== undefined && { debitosAnteriores: body.debitosAnteriores }),
          },
          include: { produtor: true },
        })
      await aplicarPrecos(tx, {
        escopo: { produtorId: salvo.produtorId }, inicio: salvo.dataInicio, fim: salvo.dataFim, precos,
      })
      // Período encurtado: colheita que saiu volta ao preço do lançamento.
      if (body.dataInicio || body.dataFim) await limparPrecosSemFechamento(tx, { produtorId: salvo.produtorId })
      return salvo
    })
    memCache.invalidate('colheita')
  } catch (e) {
    if (e instanceof ErroPreco) return NextResponse.json({ error: e.message }, { status: e.status })
    throw e
  }

  // Vincular/desvincular empréstimos depois do fechamento criado. Sem isto, um
  // fechamento salvo sem `valeIds` ficava com o empréstimo preso em ABERTO para
  // sempre: o recibo mostrava "Empr. em aberto" cheio e "Abatim. emprést."
  // zerado, e a única saída era excluir o fechamento e refazer.
  if (Array.isArray(body.valeIds)) {
    const ids: string[] = body.valeIds
    // Solta o que foi desmarcado (volta a ser dívida em aberto do produtor).
    await prisma.vale.updateMany({
      where: { fechamentoId: id, ...(ids.length > 0 && { id: { notIn: ids } }) },
      data: { status: 'ABERTO', fechamentoId: null },
    })
    // Prende os marcados. O filtro por ABERTO impede roubar vale já descontado
    // em outro fechamento; os que já eram deste continuam como estão.
    if (ids.length > 0) {
      await prisma.vale.updateMany({
        where: { id: { in: ids }, produtorId: fechamento.produtorId, status: 'ABERTO' },
        data: { status: 'DESCONTADO', fechamentoId: id },
      })
    }
  }

  return NextResponse.json(s(fechamento))
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params
  await prisma.$transaction(async (tx) => {
    await tx.vale.updateMany({
      where: { fechamentoId: id },
      data: { status: 'ABERTO', fechamentoId: null },
    })
    const { produtorId } = await tx.fechamentoPagamento.delete({ where: { id } })
    // Sem o fechamento, as colheitas voltam a valer o preço do lançamento.
    await limparPrecosSemFechamento(tx, { produtorId })
  })
  memCache.invalidate('colheita')
  return NextResponse.json({ ok: true })
}
