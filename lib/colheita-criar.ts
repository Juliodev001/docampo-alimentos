import { prisma } from '@/lib/prisma'
import { sincronizarEstoqueDaColheita, removerEstoqueDaColheita } from '@/lib/estoque-colheita'

// Corpo de uma colheita como o formulário de lançamento envia.
export type CorpoColheita = {
  data?: string
  produtoId?: string
  produtorId?: string | null
  rocaId?: string | null
  parceiroId?: string | null
  quantidadeTotal?: number
  observacao?: string | null
  preco?: number
  qualidade?: string | null
  descarte?: number
  bandeja?: number
  nrDoc?: string | null
  percDono?: number | null
  percParceiro?: number | null
}

export function colheitaValida(c: CorpoColheita) {
  return !!c.produtoId && !!c.quantidadeTotal
}

/** Grava uma colheita e lança a entrada de estoque dela. */
export async function criarColheita(c: CorpoColheita, responsavelId: string) {
  const { data, produtoId, produtorId, rocaId, parceiroId, quantidadeTotal, observacao, preco, qualidade, descarte, bandeja, nrDoc } = c

  // Percentuais: usa os enviados ou calcula pelos meeiros do produtor.
  let percParceiro = c.percParceiro ?? 0
  let percDono = c.percDono ?? (100 - percParceiro)
  if (c.percDono == null && c.percParceiro == null && produtorId) {
    const produtor = await prisma.produtor.findUnique({
      where: { id: produtorId },
      include: { parceiros: true },
    })
    if (produtor) {
      percParceiro = produtor.parceiros.reduce((s, p) => s + p.percentual, 0)
      percDono = 100 - percParceiro
    }
  }

  const qt = Number(quantidadeTotal)
  const colheita = await prisma.colheitaDiaria.create({
    data: {
      data: new Date(data as string),
      rocaId: rocaId || null,
      produtoId: produtoId as string,
      produtorId: produtorId || null,
      parceiroId: parceiroId || null,
      percDono,
      percParceiro,
      quantidadeTotal: qt,
      quantidadeDono: qt * (percDono / 100),
      quantidadeParceiro: qt * (percParceiro / 100),
      preco: preco ?? 0,
      qualidade: qualidade || null,
      descarte: descarte ?? 0,
      bandeja: bandeja ?? 0,
      nrDoc: typeof nrDoc === 'string' ? nrDoc.trim() || null : null,
      responsavelId,
      observacao: observacao || null,
    },
    include: {
      produto: true,
      produtor: { include: { parceiros: true } },
      responsavel: { select: { id: true, name: true, role: true } },
    },
  })
  // A caixa colhida entra no estoque na hora: é ela que o PDV vende.
  try {
    await sincronizarEstoqueDaColheita({
      id:              colheita.id,
      produtoId:       colheita.produtoId,
      quantidadeTotal: colheita.quantidadeTotal,
      descarte:        colheita.descarte,
      preco:           Number(colheita.preco),
      data:            colheita.data,
    })
  } catch (e) {
    await desfazerColheita(colheita.id)
    throw e
  }
  return colheita
}

/**
 * Desfaz uma colheita que acabou de ser gravada. Um lançamento que deu erro não
 * pode deixar linha para trás: com a trava da nota repetida, a pessoa não
 * conseguiria lançar a mesma nota de novo.
 */
export async function desfazerColheita(id: string) {
  await removerEstoqueDaColheita(id).catch(() => {})
  await prisma.colheitaDiaria.delete({ where: { id } }).catch((e) => {
    console.error('[desfazerColheita]', id, e instanceof Error ? e.message : e)
  })
}
