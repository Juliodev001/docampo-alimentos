import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { sincronizarEstoqueDoPedido, removerEstoqueDoPedido } from '@/lib/estoque-pedido'
import { sincronizarTituloDoPedido } from '@/lib/titulo-pedido'
import { vincularProdutos } from '@/lib/produto-item'

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const pedido = await prisma.pedido.findUnique({
    where: { id },
    include: {
      cliente: { select: { id: true, nome: true, cnpjCpf: true, telefone: true } },
      itens: true,
    },
  })
  if (!pedido) return NextResponse.json({ error: 'Pedido não encontrado' }, { status: 404 })
  return NextResponse.json(pedido)
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  const body = await req.json()

  if (body.itens) {
    if (!body.itens.length) return NextResponse.json({ error: 'O pedido precisa ter ao menos um item.' }, { status: 400 })
    const frete = Number(body.frete) || 0
    const outrasTaxas = Number(body.outrasTaxas) || 0
    const subtotal = body.itens.reduce((s: number, it: { total: number }) => s + Number(it.total), 0)
    // Mantém o item ligado ao produto cadastrado (pelo id, ou pelo nome quando a tela não manda o id).
    const itensVinc = await vincularProdutos(body.itens as { produto: string; produtoId?: string | null; unidade: string; quantidade: number; valorUnit: number; desconto: number; total: number }[])
    const pedido = await prisma.$transaction(async tx => {
      await tx.itemPedido.deleteMany({ where: { pedidoId: id } })
      return tx.pedido.update({
        where: { id },
        data: {
          frete, outrasTaxas,
          totalValor: subtotal + frete + outrasTaxas,
          itens: {
            create: itensVinc.map(it => ({
              produto:    it.produto,
              produtoId:  it.produtoId,
              unidade:    (it.unidade ?? 'CAIXA') as never,
              quantidade: it.quantidade,
              valorUnit:  it.valorUnit,
              desconto:   it.desconto ?? 0,
              total:      it.total,
            })),
          },
        },
        include: { cliente: true, transportadora: true, itens: true },
      })
    })
    // Os itens mudaram: refaz as baixas com o que ficou gravado. Sem isto,
    // trocar 10 caixas por 5 mantinha a baixa das 10.
    await sincronizarEstoqueDoPedido({
      numero: pedido.numero,
      tipo:   pedido.tipo,
      status: pedido.status,
      data:   pedido.data,
      itens:  pedido.itens.map(it => ({
        produtoId:  it.produtoId,
        produto:    it.produto,
        quantidade: it.quantidade,
        valorUnit:  String(it.valorUnit),
      })),
    })
    // O total mudou junto com os itens: o título em Contas a Receber tem que
    // cobrar o valor novo, não o da venda original.
    await sincronizarTituloDoPedido({
      id:             pedido.id,
      numero:         pedido.numero,
      clienteId:      pedido.clienteId,
      formaPagamento: pedido.formaPagamento,
      status:         pedido.status,
      totalValor:     String(pedido.totalValor),
      data:           pedido.data,
      dataCobranca:   pedido.dataCobranca,
    })
    return NextResponse.json(pedido)
  }

  const pedido = await prisma.pedido.update({
    where: { id },
    data: { status: body.status, observacao: body.observacao },
    include: { cliente: true, transportadora: true, itens: true },
  })
  // Mudança de status: cancelar devolve a mercadoria ao estoque (a baixa é
  // apagada) e reabrir volta a descontar.
  if (body.status !== undefined) {
    await sincronizarEstoqueDoPedido({
      numero: pedido.numero,
      tipo:   pedido.tipo,
      status: pedido.status,
      data:   pedido.data,
      itens:  pedido.itens.map(it => ({
        produtoId:  it.produtoId,
        produto:    it.produto,
        quantidade: it.quantidade,
        valorUnit:  String(it.valorUnit),
      })),
    })
    // Marcar a carteira como paga (na tela de Avisos) baixa o título; cancelar
    // o pedido tira ele de Contas a Receber.
    await sincronizarTituloDoPedido({
      id:             pedido.id,
      numero:         pedido.numero,
      clienteId:      pedido.clienteId,
      formaPagamento: pedido.formaPagamento,
      status:         pedido.status,
      totalValor:     String(pedido.totalValor),
      data:           pedido.data,
      dataCobranca:   pedido.dataCobranca,
    })
  }
  return NextResponse.json(pedido)
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const { id } = await params
  // Antes de apagar: a baixa precisa sair junto, senão fica descontando uma
  // venda que não existe mais. O número tem que ser lido agora — depois do
  // delete não há mais como saber qual era.
  const pedido = await prisma.pedido.findUnique({ where: { id }, select: { numero: true } })
  if (pedido) await removerEstoqueDoPedido(pedido.numero)
  await prisma.pedido.delete({ where: { id } })
  return NextResponse.json({ ok: true })
}
