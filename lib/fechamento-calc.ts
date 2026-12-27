/**
 * Cálculo canônico do fechamento de pagamento de produtores/meeiros.
 *
 * Regras de negócio (definidas em 2026-07-14; arredondamento revisado em 2026-07-17):
 * 1. A parte do meeiro é calculada por colheita: arredondarCaixas(caixas líquidas × perc%)
 *    caixas inteiras × preço. O arredondamento das caixas segue a regra: fração até 0,5
 *    arredonda para baixo, acima de 0,5 arredonda para cima (ex.: 9,5 → 9; 9,6 → 10).
 *    O produtor fica com o complemento exato, então
 *    produtor + meeiros = bruto total, sempre, sem diferença de arredondamento.
 * 2. O meeiro só participa das colheitas vinculadas a ele (parceiroId). As deduções
 *    do fechamento (combustível, embalagem, vales dinheiro, créditos, débitos
 *    anteriores) são rateadas na proporção do bruto de cada participante.
 * 3. Vales vinculados ao fechamento são dívida pessoal do produtor: descontados
 *    100% da parte dele, além do campo "Vales Dinheiro" (que é rateado como as
 *    demais deduções).
 * 4. Preço acertado no fechamento (definido em 2026-12-27): a porcentagem divide as
 *    CAIXAS, sempre igual; no fechamento dá para acertar um preço de caixa para o
 *    produtor e outro para o meeiro, por produto. Sem preço acertado vale o preço do
 *    lançamento e a conta é a de sempre. O rateio das deduções continua pelo valor
 *    LANÇADO: mexer no preço de um nunca muda o que o outro recebe.
 *
 * Toda tela que exibe valores de fechamento (novo, detalhe, recibos, dashboard)
 * DEVE usar esta função — nunca reimplementar a fórmula localmente.
 */

/**
 * Arredondamento das caixas do meeiro (definido em 2026-07-17).
 * A fração até 0,5 arredonda para baixo; acima de 0,5 arredonda para cima.
 * Ex.: 9,5 → 9; 9,6 → 10; 9,4 → 9. Deve ser usado em toda tela/recibo que
 * calcula a quantidade de caixas do meeiro — nunca reimplementar com Math.floor.
 */
export function arredondarCaixas(caixas: number): number {
  return Math.ceil(caixas - 0.5)
}

/** Número, texto ou Decimal do Prisma — Number() entende os três. */
type Valor = number | string | { toNumber(): number }

export type ColheitaCalc = {
  quantidadeTotal: number
  descarte: number
  preco: Valor
  parceiroId?: string | null
  percParceiro?: number
  /** Preço da caixa acertado no fechamento (null = vale o do lançamento). */
  precoProdutor?: Valor | null
  precoMeeiro?: Valor | null
}

type Precos = Pick<ColheitaCalc, 'preco' | 'precoProdutor' | 'precoMeeiro'>
/** Preço da caixa que vale para o meeiro: o acertado no fechamento ou o lançado. */
export function precoDoMeeiro(c: Precos): number {
  return Number(c.precoMeeiro ?? c.preco)
}
/** Preço da caixa que vale para o produtor: o acertado no fechamento ou o lançado. */
export function precoDoProdutor(c: Precos): number {
  return Number(c.precoProdutor ?? c.preco)
}

/**
 * Divide uma colheita: caixas de cada um (pela porcentagem) e valor de cada um
 * (caixas × o preço dele). Colheita sem meeiro é toda do produtor.
 */
export function dividirColheita(c: ColheitaCalc) {
  const caixas = c.quantidadeTotal - c.descarte
  const caixasMeeiro = c.parceiroId ? arredondarCaixas(caixas * ((c.percParceiro ?? 0) / 100)) : 0
  const pm = precoDoMeeiro(c)
  const pp = precoDoProdutor(c)
  const brutoMeeiro = caixasMeeiro * pm
  // Com o mesmo preço para os dois, o produtor fica com o complemento exato do
  // total — sem sobra de centavo por arredondamento.
  const brutoProdutor = pm === pp ? caixas * pp - brutoMeeiro : (caixas - caixasMeeiro) * pp
  return { caixas, caixasMeeiro, brutoMeeiro, brutoProdutor }
}

/** Quanto a Do Campo paga por esta colheita (produtor + meeiro). */
export function custoColheita(c: ColheitaCalc): number {
  const d = dividirColheita(c)
  return d.brutoMeeiro + d.brutoProdutor
}

export type DeducoesCalc = {
  combustivel: number | string
  bandejaEmbalagem: number | string
  valesDinheiro: number | string
  creditos: number | string
  debitosAnteriores: number | string
}

export type ParticipacaoMeeiro = {
  parceiroId: string
  caixas: number
  bruto: number
  /** Fatia das deduções que cabe a ele (0 a 1). */
  fracaoDeducao: number
  deducaoRateada: number
  liquido: number
  /** A parte do PRODUTOR nas colheitas deste meeiro (detalhamento do recibo). */
  produtorBruto: number
  produtorLiquido: number
}

export type ResultadoFechamento = {
  totalCaixas: number
  totalBruto: number
  /** Deduções compartilhadas (combustível + embalagem + vales dinheiro + créditos + débitos) */
  totalDeducoes: number
  /** Soma dos vales vinculados — abatimento pessoal do produtor */
  valesVinculados: number
  meeiros: ParticipacaoMeeiro[]
  produtor: {
    bruto: number
    fracaoDeducao: number
    deducaoRateada: number
    abatimentoVales: number
    liquido: number
  }
  /** totalBruto − totalDeducoes − valesVinculados (soma dos líquidos de todos) */
  liquidoTotal: number
}

export function calcularFechamento(
  colheitas: ColheitaCalc[],
  deducoes: DeducoesCalc,
  valesVinculados: number | string = 0,
): ResultadoFechamento {
  let totalCaixas = 0
  let totalBruto = 0
  let brutoProdutor = 0
  // Base do rateio das deduções: valor pelo preço LANÇADO (regra 4).
  let baseTotal = 0
  let baseProdutor = 0
  let caixasProdutor = 0
  const novo = () => ({
    caixas: 0, bruto: 0, base: 0,
    produtorCaixas: 0, produtorBruto: 0, produtorBase: 0,
  })
  const meeirosMap = new Map<string, ReturnType<typeof novo>>()

  for (const c of colheitas) {
    const d = dividirColheita(c)
    const lancado = dividirColheita({ ...c, precoProdutor: null, precoMeeiro: null })
    totalCaixas += d.caixas
    totalBruto += d.brutoMeeiro + d.brutoProdutor
    baseTotal += lancado.brutoMeeiro + lancado.brutoProdutor
    brutoProdutor += d.brutoProdutor
    baseProdutor += lancado.brutoProdutor
    caixasProdutor += d.caixas - d.caixasMeeiro

    if (c.parceiroId) {
      const atual = meeirosMap.get(c.parceiroId) ?? novo()
      atual.caixas += d.caixasMeeiro
      atual.bruto += d.brutoMeeiro
      atual.base += lancado.brutoMeeiro
      atual.produtorCaixas += d.caixas - d.caixasMeeiro
      atual.produtorBruto += d.brutoProdutor
      atual.produtorBase += lancado.brutoProdutor
      meeirosMap.set(c.parceiroId, atual)
    }
  }

  const totalDeducoes =
    Number(deducoes.combustivel) +
    Number(deducoes.bandejaEmbalagem) +
    Number(deducoes.valesDinheiro) +
    Number(deducoes.creditos) +
    Number(deducoes.debitosAnteriores)
  const vales = Number(valesVinculados)

  // Tudo lançado sem preço (zerado) e acertado só no fechamento: não há valor
  // lançado para ratear, então a fatia é pelas caixas.
  const fracao = (base: number, caixas: number) =>
    baseTotal > 0 ? base / baseTotal
      : totalBruto > 0 && totalCaixas > 0 ? caixas / totalCaixas
        : 0

  const meeiros: ParticipacaoMeeiro[] = Array.from(meeirosMap.entries()).map(
    ([parceiroId, m]) => {
      const fracaoDeducao = fracao(m.base, m.caixas)
      const deducaoRateada = totalDeducoes * fracaoDeducao
      return {
        parceiroId,
        caixas: m.caixas,
        bruto: m.bruto,
        fracaoDeducao,
        deducaoRateada,
        liquido: m.bruto - deducaoRateada,
        produtorBruto: m.produtorBruto,
        produtorLiquido: m.produtorBruto - totalDeducoes * fracao(m.produtorBase, m.produtorCaixas),
      }
    },
  )

  const fracaoProdutor = fracao(baseProdutor, caixasProdutor)
  const deducaoProdutor = totalDeducoes * fracaoProdutor
  const produtor = {
    bruto: brutoProdutor,
    fracaoDeducao: fracaoProdutor,
    deducaoRateada: deducaoProdutor,
    abatimentoVales: vales,
    liquido: brutoProdutor - deducaoProdutor - vales,
  }

  return {
    totalCaixas,
    totalBruto,
    totalDeducoes,
    valesVinculados: vales,
    meeiros,
    produtor,
    liquidoTotal: totalBruto - totalDeducoes - vales,
  }
}
