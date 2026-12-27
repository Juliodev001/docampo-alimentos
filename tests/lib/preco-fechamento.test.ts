import { describe, it, expect } from 'vitest'
import { calcularFechamento, custoColheita } from '@/lib/fechamento-calc'
import { comPrecosEditados, precosParaEnviar, temPrecoInvalido } from '@/lib/precos-fechamento'

const SEM = { combustivel: 0, bandejaEmbalagem: 0, valesDinheiro: 0, creditos: 0, debitosAnteriores: 0 }
const colheita = { produtoId: 'p', quantidadeTotal: 100, descarte: 0, preco: 12, parceiroId: 'm', percParceiro: 40 }

describe('preço da caixa acertado no fechamento', () => {
  it('sem acerto, calcula como sempre: o produtor fica com o complemento', () => {
    const r = calcularFechamento([colheita], SEM)
    expect(r.meeiros[0].bruto).toBe(480)
    expect(r.produtor.bruto).toBe(720)
    expect(r.totalBruto).toBe(1200)
  })

  it('40% a R$ 10 e 60% a R$ 12: a porcentagem divide as caixas', () => {
    const r = calcularFechamento([{ ...colheita, precoMeeiro: 10, precoProdutor: 12 }], SEM)
    expect(r.meeiros[0]).toMatchObject({ caixas: 40, bruto: 400 })
    expect(r.produtor.bruto).toBe(720)
    expect(r.totalBruto).toBe(1120)
  })

  it('mexer no preço de um não muda o que o outro recebe, nem com deduções', () => {
    const ded = { ...SEM, combustivel: 50, bandejaEmbalagem: 30 }
    const antes = calcularFechamento([colheita], ded)
    const depois = calcularFechamento([{ ...colheita, precoMeeiro: 10 }], ded)
    expect(depois.produtor.liquido).toBe(antes.produtor.liquido)
    expect(depois.meeiros[0].liquido).toBe(antes.meeiros[0].liquido - 80)
    expect(depois.produtor.liquido + depois.meeiros[0].liquido).toBeCloseTo(depois.liquidoTotal, 8)
  })

  it('lançado zerado e acertado no fechamento: as deduções vão pelas caixas', () => {
    const r = calcularFechamento([{ ...colheita, preco: 0, precoMeeiro: 10, precoProdutor: 12 }], { ...SEM, combustivel: 100 })
    expect(r.meeiros[0].liquido).toBe(360)
    expect(r.produtor.liquido).toBe(660)
    expect(r.liquidoTotal).toBe(1020)
  })

  it('custo da Do Campo é o que se paga aos dois', () => {
    expect(custoColheita(colheita)).toBe(1200)
    expect(custoColheita({ ...colheita, precoMeeiro: 10, precoProdutor: 12 })).toBe(1120)
    expect(custoColheita({ ...colheita, parceiroId: null, precoProdutor: 11 })).toBe(1100)
  })
})

describe('bloquinhos da tela', () => {
  it('só envia o que foi mexido; apagado volta ao preço do lançamento', () => {
    expect(precosParaEnviar({ p: { meeiro: '10,50' }, q: { produtor: '' } })).toEqual([
      { produtoId: 'p', lado: 'meeiro', preco: 10.5 },
      { produtoId: 'q', lado: 'produtor', preco: null },
    ])
  })
  it('zero e negativo são inválidos', () => {
    expect(temPrecoInvalido({ p: { meeiro: '0' } })).toBe(true)
    expect(temPrecoInvalido({ p: { meeiro: '-1' } })).toBe(true)
    expect(temPrecoInvalido({ p: { meeiro: '' } })).toBe(false)
  })
  it('a prévia não põe preço de meeiro em colheita sem meeiro', () => {
    const [a, b] = comPrecosEditados([colheita, { ...colheita, parceiroId: null }], { p: { meeiro: '10' } })
    expect(a).toMatchObject({ precoMeeiro: 10 })
    expect(b).not.toHaveProperty('precoMeeiro')
  })
})
