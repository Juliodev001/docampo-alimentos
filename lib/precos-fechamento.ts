// Preço da caixa acertado no fechamento, por produto e por lado (produtor ou
// meeiro). Aqui fica só o que a tela usa; quem grava é lib/precos-fechamento-db.
//
// Na tela só existe o que a pessoa MEXEU: bloquinho que ninguém tocou não é
// enviado e o preço gravado fica como está. Bloquinho apagado ('') volta para o
// preço do lançamento.

export type LadoPreco = 'produtor' | 'meeiro'
export type PrecosEditados = Record<string, Partial<Record<LadoPreco, string>>>
export type PrecoFechamento = { produtoId: string; lado: LadoPreco; preco: number | null }

const LADOS: LadoPreco[] = ['produtor', 'meeiro']

/** '' → null (volta ao lançado); número maior que zero → ele; resto → undefined. */
export function lerPreco(texto: string | undefined): number | null | undefined {
  if (texto === undefined) return undefined
  const t = texto.trim().replace(',', '.')
  if (t === '') return null
  const n = Number(t)
  return Number.isFinite(n) && n > 0 && n < 1_000_000 ? n : undefined
}

export function precosParaEnviar(ed: PrecosEditados): PrecoFechamento[] {
  const saida: PrecoFechamento[] = []
  for (const [produtoId, lados] of Object.entries(ed)) {
    for (const lado of LADOS) {
      const preco = lerPreco(lados[lado])
      if (preco !== undefined) saida.push({ produtoId, lado, preco })
    }
  }
  return saida
}

/** Bloquinho preenchido com algo que não é um preço (ex.: 0 ou negativo). */
export function temPrecoInvalido(ed: PrecosEditados): boolean {
  return Object.values(ed).some(lados =>
    LADOS.some(l => lados[l] !== undefined && lerPreco(lados[l]) === undefined))
}

type ComPreco = {
  produtoId: string
  parceiroId?: string | null
  precoProdutor?: unknown
  precoMeeiro?: unknown
}

/** As colheitas como vão ficar depois de salvar — para a prévia da tela. */
export function comPrecosEditados<T extends ComPreco>(colheitas: T[], ed: PrecosEditados): T[] {
  if (Object.keys(ed).length === 0) return colheitas
  return colheitas.map(c => {
    const lados = ed[c.produtoId]
    if (!lados) return c
    const p = lerPreco(lados.produtor)
    const m = lerPreco(lados.meeiro)
    return {
      ...c,
      ...(p !== undefined && { precoProdutor: p }),
      ...(m !== undefined && c.parceiroId && { precoMeeiro: m }),
    }
  })
}
