import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { custoColheita } from '@/lib/fechamento-calc'

// Resumo do Controle de Roça: o que ENTROU (lançamentos de colheita) e o que
// SAIU (vendas do PDV + pedidos de venda) num dia, semana ou mês, por produto.
//
// Datas: cada registro conta no dia de calendário em que foi lançado — a data
// UTC gravada (colheita à meia-noite UTC, venda do PDV ao meio-dia UTC), igual
// ao Dashboard. A semana vai de segunda a domingo.
//
// Entrada  = caixas líquidas (quantidade − descarte) × preço pago: o acertado no
//            fechamento ou, sem ele, o do lançamento (lib/fechamento-calc.ts).
// Venda    = itens de pedidos PDV/VENDA não cancelados, pelo valor do item
//            (já com desconto). A venda é ligada ao produto pelo id gravado
//            no item; vendas antigas, sem id, ainda pelo nome.

type Periodo = 'dia' | 'semana' | 'mes'

const startOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()))
const endOfDay = (d: Date) => new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999))
const ymd = (d: Date) => d.toISOString().slice(0, 10)
const normalizar = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase().replace(/\s+/g, ' ')

function refParaData(ref: string | null) {
  const v = (ref ?? '').slice(0, 10)
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const d = new Date(`${v}T12:00:00.000Z`)
    if (!isNaN(d.getTime())) return d
  }
  const now = new Date()
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 12))
}

function getRange(periodo: Periodo, ref: Date) {
  if (periodo === 'dia') return { inicio: startOfDay(ref), fim: endOfDay(ref) }
  if (periodo === 'semana') {
    const inicio = startOfDay(ref)
    inicio.setUTCDate(inicio.getUTCDate() - ((inicio.getUTCDay() + 6) % 7))
    const fim = new Date(inicio)
    fim.setUTCDate(fim.getUTCDate() + 6)
    return { inicio, fim: endOfDay(fim) }
  }
  return {
    inicio: new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth(), 1)),
    fim: new Date(Date.UTC(ref.getUTCFullYear(), ref.getUTCMonth() + 1, 0, 23, 59, 59, 999)),
  }
}

type Totais = {
  entradaQtd: number; descarte: number; compraValor: number; nLanc: number
  vendaQtd: number; vendaValor: number; nVendas: number
}
const vazio = (): Totais => ({ entradaQtd: 0, descarte: 0, compraValor: 0, nLanc: 0, vendaQtd: 0, vendaValor: 0, nVendas: 0 })

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const sp = req.nextUrl.searchParams
  const p = sp.get('periodo')
  const periodo: Periodo = p === 'dia' || p === 'mes' ? p : 'semana'
  const { inicio, fim } = getRange(periodo, refParaData(sp.get('ref')))

  const [produtos, colheitas, pedidos] = await Promise.all([
    prisma.produto.findMany({ select: { id: true, nome: true, unidade: true, ativo: true }, orderBy: { nome: 'asc' } }),
    prisma.colheitaDiaria.findMany({
      where: { data: { gte: inicio, lte: fim } },
      select: {
        id: true, data: true, quantidadeTotal: true, descarte: true, preco: true, nrDoc: true,
        precoProdutor: true, precoMeeiro: true, parceiroId: true, percParceiro: true,
        produtoId: true,
        produtor: { select: { nome: true } },
        parceiro: { select: { nome: true } },
      },
      orderBy: [{ data: 'asc' }, { createdAt: 'asc' }],
    }),
    prisma.pedido.findMany({
      where: { tipo: { in: ['PDV', 'VENDA'] }, status: { not: 'CANCELADO' }, data: { gte: inicio, lte: fim } },
      select: {
        id: true, numero: true, tipo: true, data: true,
        cliente: { select: { nome: true } },
        itens: { select: { produto: true, produtoId: true, unidade: true, quantidade: true, valorUnit: true, total: true } },
      },
      orderBy: [{ data: 'asc' }, { numero: 'asc' }],
    }),
  ])

  // Liga o nome do item vendido ao produto cadastrado. Venda de algo que não
  // existe mais no cadastro (avulso, produto renomeado) vira um produto à parte
  // com o próprio nome, para nada sumir da conta.
  const porNome = new Map<string, string>()
  for (const pr of produtos) if (!porNome.has(normalizar(pr.nome))) porNome.set(normalizar(pr.nome), pr.id)
  const avulsos = new Map<string, { id: string; nome: string; unidade: string }>()
  const idsProdutos = new Set(produtos.map(pr => pr.id))
  const chaveVenda = (nome: string, unidade: string, produtoId?: string | null) => {
    if (produtoId && idsProdutos.has(produtoId)) return produtoId
    const id = porNome.get(normalizar(nome))
    if (id) return id
    const k = `nome:${normalizar(nome)}`
    if (!avulsos.has(k)) avulsos.set(k, { id: k, nome: nome.trim(), unidade })
    return k
  }

  // dias[data][produto] = totais
  const dias = new Map<string, Map<string, Totais>>()
  const pegar = (data: string, prod: string) => {
    if (!dias.has(data)) dias.set(data, new Map())
    const m = dias.get(data)!
    if (!m.has(prod)) m.set(prod, vazio())
    return m.get(prod)!
  }

  for (const c of colheitas) {
    const t = pegar(ymd(c.data), c.produtoId)
    const liquido = c.quantidadeTotal - c.descarte
    t.entradaQtd += liquido
    t.descarte += c.descarte
    t.compraValor += custoColheita(c)
    t.nLanc += 1
  }
  for (const ped of pedidos) {
    for (const it of ped.itens) {
      const t = pegar(ymd(ped.data), chaveVenda(it.produto, it.unidade, it.produtoId))
      t.vendaQtd += it.quantidade
      t.vendaValor += Number(it.total)
      t.nVendas += 1
    }
  }

  const usados = new Set<string>()
  for (const m of dias.values()) for (const k of m.keys()) usados.add(k)

  const listaProdutos = [
    ...produtos
      .filter(pr => usados.has(pr.id) || (pr.ativo && normalizar(pr.nome).includes('morango')))
      .map(pr => ({ id: pr.id, nome: pr.nome, unidade: String(pr.unidade), morango: normalizar(pr.nome).includes('morango') })),
    ...[...avulsos.values()].map(a => ({ ...a, unidade: String(a.unidade), morango: normalizar(a.nome).includes('morango') })),
  ]

  const resposta = {
    periodo,
    inicio: ymd(inicio),
    fim: ymd(fim),
    produtos: listaProdutos,
    dias: [...dias.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([data, m]) => ({ data, produtos: Object.fromEntries(m) })),
    // No dia, cada lançamento e cada venda, do jeito que foram registrados.
    detalhes: periodo !== 'dia' ? null : {
      lancamentos: colheitas.map(c => ({
        id: c.id,
        produtoId: c.produtoId,
        produtor: c.produtor?.nome ?? '—',
        meeiro: c.parceiro?.nome ?? null,
        nrDoc: c.nrDoc,
        quantidade: c.quantidadeTotal,
        descarte: c.descarte,
        preco: Number(c.preco),
        /** O que se paga pelo lançamento (preço acertado no fechamento, se houver). */
        custo: custoColheita(c),
      })),
      vendas: pedidos.flatMap(ped => ped.itens.map((it, i) => ({
        id: `${ped.id}-${i}`,
        produtoId: chaveVenda(it.produto, it.unidade, it.produtoId),
        numero: ped.numero,
        tipo: ped.tipo,
        cliente: ped.cliente?.nome ?? '—',
        produto: it.produto,
        quantidade: it.quantidade,
        valorUnit: Number(it.valorUnit),
        total: Number(it.total),
      }))),
    },
  }
  return NextResponse.json(resposta)
}
