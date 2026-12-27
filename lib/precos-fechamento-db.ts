import type { Prisma } from '@/app/generated/prisma/client'
import { arredondarCaixas, precoDoMeeiro } from '@/lib/fechamento-calc'
import type { PrecoFechamento } from '@/lib/precos-fechamento'

// Grava o preço da caixa acertado no fechamento (regra 4 de lib/fechamento-calc).
//
// O preço acertado fica em ColheitaDiaria.precoProdutor / precoMeeiro, ao lado do
// preço lançado, que nunca é alterado. Como o fechamento do produtor e o do
// meeiro leem as mesmas colheitas, o que um acerta o outro já enxerga.

type Tx = Prisma.TransactionClient

export class ErroPreco extends Error {
  constructor(msg: string, public status = 409) { super(msg) }
}

const dia = (d: Date) => d.toISOString().slice(0, 10)
const dataBR = (ds: string) => ds.split('-').reverse().join('/')
function diaSeguinte(d: Date) {
  const x = new Date(`${dia(d)}T00:00:00.000Z`)
  x.setUTCDate(x.getUTCDate() + 1)
  return x
}
const cobre = (f: { dataInicio: Date; dataFim: Date }, d: Date) =>
  dia(f.dataInicio) <= dia(d) && dia(d) <= dia(f.dataFim)

/** Confere o que veio da tela. Sem `precos` no corpo, não há nada a mudar. */
export function lerPrecosDoCorpo(v: unknown, lados: PrecoFechamento['lado'][]): PrecoFechamento[] {
  if (v === undefined || v === null) return []
  if (!Array.isArray(v) || v.length > 500) throw new ErroPreco('Preços do fechamento inválidos.', 400)
  return v.map((x) => {
    const ok =
      x && typeof x.produtoId === 'string' && lados.includes(x.lado) &&
      (x.preco === null || (typeof x.preco === 'number' && Number.isFinite(x.preco) && x.preco > 0 && x.preco < 1_000_000))
    if (!ok) throw new ErroPreco('O preço da caixa precisa ser maior que zero.', 400)
    return { produtoId: x.produtoId, lado: x.lado, preco: x.preco }
  })
}

/**
 * Aplica os preços nas colheitas do período. Trava quem já foi pago e corrige o
 * valor dos fechamentos de meeiro ainda pendentes que usam essas colheitas
 * (o deles é gravado, não calculado na hora).
 */
export async function aplicarPrecos(tx: Tx, op: {
  escopo: { produtorId: string } | { parceiroId: string }
  inicio: Date
  fim: Date
  precos: PrecoFechamento[]
  /** Fechamento de meeiro cujo valor já vem calculado da tela. */
  meeiroEmEdicaoId?: string
}) {
  if (op.precos.length === 0) return
  const colheitas = await tx.colheitaDiaria.findMany({
    where: {
      ...op.escopo,
      produtoId: { in: [...new Set(op.precos.map(p => p.produtoId))] },
      data: { gte: op.inicio, lt: diaSeguinte(op.fim) },
    },
    select: {
      id: true, data: true, produtoId: true, produtorId: true, parceiroId: true,
      quantidadeTotal: true, descarte: true, percParceiro: true,
      preco: true, precoProdutor: true, precoMeeiro: true,
    },
  })

  const igual = (a: unknown, b: number | null) => (a == null ? b === null : b !== null && Number(a) === b)
  const ajustes = new Map<string, number>()

  for (const p of op.precos) {
    const campo = p.lado === 'produtor' ? 'precoProdutor' as const : 'precoMeeiro' as const
    const alvos = colheitas.filter(c =>
      c.produtoId === p.produtoId && (p.lado === 'produtor' || c.parceiroId) && !igual(c[campo], p.preco))
    if (alvos.length === 0) continue

    if (p.lado === 'produtor') {
      const ids = [...new Set(alvos.map(c => c.produtorId).filter((x): x is string => !!x))]
      const pagos = await tx.fechamentoPagamento.findMany({
        where: { produtorId: { in: ids }, status: 'PAGO' },
        select: { produtorId: true, dataInicio: true, dataFim: true },
      })
      const f = pagos.find(x => alvos.some(c => c.produtorId === x.produtorId && cobre(x, c.data)))
      if (f) throw new ErroPreco(`O fechamento do produtor de ${dataBR(dia(f.dataInicio))} a ${dataBR(dia(f.dataFim))} já está pago. O preço dele não pode mais mudar.`)
    } else {
      const ids = [...new Set(alvos.map(c => c.parceiroId as string))]
      const fechs = await tx.fechamentoMeeiro.findMany({
        where: { parceiroId: { in: ids } },
        select: { id: true, parceiroId: true, dataInicio: true, dataFim: true, status: true, parceiro: { select: { nome: true } } },
      })
      for (const c of alvos) {
        for (const f of fechs) {
          if (f.parceiroId !== c.parceiroId || !cobre(f, c.data)) continue
          if (f.status === 'PAGO') {
            throw new ErroPreco(`O meeiro ${f.parceiro.nome} já foi pago no fechamento de ${dataBR(dia(f.dataInicio))} a ${dataBR(dia(f.dataFim))}. O preço dele não pode mais mudar.`)
          }
          if (f.id === op.meeiroEmEdicaoId) continue
          const caixas = arredondarCaixas((c.quantidadeTotal - c.descarte) * (c.percParceiro / 100))
          const antes = precoDoMeeiro(c)
          const depois = p.preco ?? Number(c.preco)
          ajustes.set(f.id, (ajustes.get(f.id) ?? 0) + caixas * (depois - antes))
        }
      }
    }

    await tx.colheitaDiaria.updateMany({
      where: { id: { in: alvos.map(c => c.id) } },
      data: { [campo]: p.preco },
    })
  }

  for (const [id, delta] of ajustes) {
    if (delta === 0) continue
    const f = await tx.fechamentoMeeiro.findUniqueOrThrow({ where: { id }, select: { valorBruto: true, valorPago: true } })
    await tx.fechamentoMeeiro.update({
      where: { id },
      data: {
        valorBruto: Math.max(0, Number(f.valorBruto) + delta),
        valorPago: Math.max(0, Number(f.valorPago) + delta),
      },
    })
  }
}

/**
 * Tira o preço acertado das colheitas que ficaram fora de qualquer fechamento
 * (fechamento excluído, período encurtado, colheita que mudou de dia). Elas
 * voltam a valer o preço do lançamento. O preço do meeiro continua enquanto
 * houver fechamento dele OU do produtor cobrindo o dia.
 */
export async function limparPrecosSemFechamento(
  tx: Tx,
  onde: { produtorId: string } | { parceiroId: string } | { id: string },
) {
  const colheitas = await tx.colheitaDiaria.findMany({
    where: { ...onde, OR: [{ precoProdutor: { not: null } }, { precoMeeiro: { not: null } }] },
    select: { id: true, data: true, produtorId: true, parceiroId: true, precoProdutor: true, precoMeeiro: true },
  })
  if (colheitas.length === 0) return
  const ids = (k: 'produtorId' | 'parceiroId') =>
    [...new Set(colheitas.map(c => c[k]).filter((x): x is string => !!x))]
  const [doProdutor, doMeeiro] = [
    await tx.fechamentoPagamento.findMany({
      where: { produtorId: { in: ids('produtorId') } },
      select: { produtorId: true, dataInicio: true, dataFim: true },
    }),
    await tx.fechamentoMeeiro.findMany({
      where: { parceiroId: { in: ids('parceiroId') } },
      select: { parceiroId: true, dataInicio: true, dataFim: true },
    }),
  ]
  const semProdutor: string[] = []
  const semMeeiro: string[] = []
  for (const c of colheitas) {
    const p = doProdutor.some(f => f.produtorId === c.produtorId && cobre(f, c.data))
    const m = !!c.parceiroId && doMeeiro.some(f => f.parceiroId === c.parceiroId && cobre(f, c.data))
    if (c.precoProdutor != null && !p) semProdutor.push(c.id)
    if (c.precoMeeiro != null && !(c.parceiroId && (p || m))) semMeeiro.push(c.id)
  }
  if (semProdutor.length > 0)
    await tx.colheitaDiaria.updateMany({ where: { id: { in: semProdutor } }, data: { precoProdutor: null } })
  if (semMeeiro.length > 0)
    await tx.colheitaDiaria.updateMany({ where: { id: { in: semMeeiro } }, data: { precoMeeiro: null } })
}
