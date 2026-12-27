'use client'
import { useId } from 'react'
import { dividirColheita, precoDoMeeiro, precoDoProdutor, type ColheitaCalc } from '@/lib/fechamento-calc'
import { comPrecosEditados, lerPreco, type LadoPreco, type PrecosEditados } from '@/lib/precos-fechamento'

const NAVY = '#2d3561'
const GREEN = '#15803d'
const ROXO = '#7c3aed'
const VERMELHO = '#b91c1c'

const fmtR = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const fmtN = (v: number) => v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const fmtQ = (v: number) => v.toLocaleString('pt-BR', { maximumFractionDigits: 1 })

export type ColheitaPreco = ColheitaCalc & { produtoId: string; produtoNome: string }

/** "16,00" ou "16,00 a 20,00". */
function faixa(valores: number[]) {
  const min = Math.min(...valores)
  const max = Math.max(...valores)
  return min === max ? fmtN(min) : `${fmtN(min)} a ${fmtN(max)}`
}
const unicos = <T,>(v: T[]) => [...new Set(v)]

/**
 * Os dois "bloquinhos" do fechamento: o preço da caixa do meeiro e o do
 * produtor, por produto. A porcentagem continua dividindo as caixas; aqui muda
 * só quanto vale a caixa de cada um. Regra 4 de lib/fechamento-calc.
 */
export default function PrecosFechamento({ colheitas, valor, onChange, lados = ['meeiro', 'produtor'], travado }: {
  colheitas: ColheitaPreco[]
  valor: PrecosEditados
  onChange: (v: PrecosEditados) => void
  lados?: LadoPreco[]
  /** Motivo de não dar para mexer (ex.: fechamento já pago). */
  travado?: string
}) {
  // Dois modais podem estar abertos juntos (fechar e editar): ids separados.
  const uid = useId()
  if (colheitas.length === 0) return null
  const novas = comPrecosEditados(colheitas, valor)
  const produtos = unicos(colheitas.map(c => c.produtoId))
  // No fechamento do meeiro interessa só a parte dele.
  const total = (cs: ColheitaPreco[]) => cs.reduce((s, c) => {
    const d = dividirColheita(c)
    return s + (lados.includes('meeiro') ? d.brutoMeeiro : 0) + (lados.includes('produtor') ? d.brutoProdutor : 0)
  }, 0)
  const lancado = total(colheitas.map(c => ({ ...c, precoMeeiro: null, precoProdutor: null })))
  const acertado = total(novas)
  const diferenca = Math.round((acertado - lancado) * 100) / 100

  return (
    <div style={{ border: '1.5px solid #e0e7ff', borderRadius: 10, padding: '12px 14px', background: '#fff' }}>
      <div style={{ fontSize: 13, fontWeight: 700, color: NAVY }}>Preço da caixa neste fechamento</div>
      <div style={{ fontSize: 12, color: '#6b7280', margin: '2px 0 10px', lineHeight: 1.4 }}>
        {travado ?? 'A porcentagem continua a mesma. Deixe em branco para usar o preço do lançamento.'}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {produtos.map(pid => {
          const doProduto = colheitas.filter(c => c.produtoId === pid)
          const doProdutoNovas = novas.filter(c => c.produtoId === pid)
          return (
            <div key={pid}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', fontSize: 12, marginBottom: 6 }}>
                <strong style={{ color: '#1f2937' }}>{doProduto[0].produtoNome}</strong>
                <span style={{ color: '#6b7280' }}>lançado a {faixa(doProduto.map(c => Number(c.preco)))}</span>
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {lados.map(lado => {
                  const campo = lado === 'meeiro' ? 'precoMeeiro' : 'precoProdutor'
                  const caixasDe = (c: ColheitaPreco) => {
                    const d = dividirColheita(c)
                    return lado === 'meeiro' ? d.caixasMeeiro : d.caixas - d.caixasMeeiro
                  }
                  const minhas = doProduto.filter(c => caixasDe(c) > 0)
                  if (minhas.length === 0) return null
                  const caixas = minhas.reduce((s, c) => s + caixasDe(c), 0)
                  const bruto = doProdutoNovas.reduce((s, c) => {
                    const d = dividirColheita(c)
                    return s + (lado === 'meeiro' ? d.brutoMeeiro : d.brutoProdutor)
                  }, 0)
                  const percs = unicos(minhas.map(c => c.parceiroId
                    ? (lado === 'meeiro' ? c.percParceiro ?? 0 : 100 - (c.percParceiro ?? 0))
                    : 100))
                  // O que já está gravado: um preço só para todas, vários ou nenhum.
                  const gravados = unicos(minhas.map(c => c[campo] == null ? null : Number(c[campo])))
                  const gravado = gravados.length === 1 && gravados[0] !== null ? String(gravados[0]) : ''
                  const texto = valor[pid]?.[lado] ?? gravado
                  const invalido = texto.trim() !== '' && lerPreco(texto) === undefined
                  const cor = lado === 'meeiro' ? ROXO : NAVY
                  const id = `preco-${uid}-${pid}-${lado}`
                  return (
                    <div key={lado} style={{ flex: '1 1 150px', minWidth: 0, border: `1.5px solid ${invalido ? VERMELHO : `${cor}33`}`, borderRadius: 10, padding: '8px 10px', background: `${cor}08` }}>
                      <label htmlFor={id} style={{ display: 'block', fontSize: 12, fontWeight: 700, color: cor, marginBottom: 4 }}>
                        {lado === 'meeiro' ? 'Meeiro' : 'Produtor'}{percs.length === 1 ? ` (${fmtQ(percs[0])}%)` : ''}
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ fontSize: 13, color: '#6b7280' }}>R$</span>
                        <input
                          id={id}
                          type="number" inputMode="decimal" min="0.01" step="0.01"
                          disabled={!!travado}
                          value={texto}
                          placeholder={gravados.length > 1 ? 'vários' : faixa(minhas.map(c => Number(c.preco)))}
                          onChange={e => onChange({ ...valor, [pid]: { ...valor[pid], [lado]: e.target.value } })}
                          style={{ flex: 1, minWidth: 0, width: '100%', boxSizing: 'border-box', border: '1.5px solid #e5e7eb', borderRadius: 8, padding: '8px 10px', fontSize: 15, fontWeight: 700, color: cor, background: travado ? '#f3f4f6' : '#fff', outline: 'none', fontFamily: 'inherit' }}
                        />
                      </div>
                      <div style={{ fontSize: 12, color: invalido ? VERMELHO : '#4b5563', marginTop: 5 }}>
                        {invalido ? 'O preço precisa ser maior que zero' : <>{fmtQ(caixas)} cx = <strong>{fmtR(bruto)}</strong></>}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>

      {diferenca !== 0 && (
        <div style={{ marginTop: 10, paddingTop: 8, borderTop: '1px solid #e0e7ff', fontSize: 12, color: '#4b5563', display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
          <span>Pelo lançamento: {fmtR(lancado)}</span>
          <span>Com estes preços: <strong style={{ color: NAVY }}>{fmtR(acertado)}</strong> <span style={{ color: diferenca < 0 ? GREEN : VERMELHO }}>({diferenca > 0 ? '+' : '−'}{fmtR(Math.abs(diferenca))})</span></span>
        </div>
      )}
    </div>
  )
}

/** Preço numa linha de tabela: o lançado e, se houver, o acertado de cada um. */
export function PrecoComAcerto({ c }: { c: ColheitaCalc }) {
  const acerto = [
    c.precoProdutor != null && `produtor ${fmtN(precoDoProdutor(c))}`,
    c.precoMeeiro != null && c.parceiroId && `meeiro ${fmtN(precoDoMeeiro(c))}`,
  ].filter(Boolean)
  return (
    <>
      {fmtR(Number(c.preco))}
      {acerto.length > 0 && (
        <span style={{ display: 'block', fontSize: 11, color: NAVY, fontWeight: 600 }}>acertado: {acerto.join(' · ')}</span>
      )}
    </>
  )
}

