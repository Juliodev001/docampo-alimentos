'use client'
import { useState, useEffect, useRef } from 'react'
import { useParams, useRouter } from 'next/navigation'
import Link from 'next/link'
import { motion, AnimatePresence } from 'motion/react'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faChevronLeft, faPrint, faCircleCheck, faTrash, faComment } from '@fortawesome/free-solid-svg-icons'
import PageSkeleton from '@/components/page-skeleton'
import { useToast } from '@/components/toast'
import { calcularFechamento, custoColheita } from '@/lib/fechamento-calc'
import { PrecoComAcerto } from '@/components/precos-fechamento'

const GREEN = '#5ab952'
const NAVY = '#2d3561'
const PINK = '#e8255a'
const ORANGE = '#e87320'
const WA = '#25D366'

type Produto = { id: string; nome: string; unidade: string }
type Parceiro = { id: string; nome: string; percentual: number }
type Produtor = { id: string; nome: string; cpf: string | null; telefone: string | null; parceiros: Parceiro[] }
type Colheita = {
  id: string; data: string; produto: Produto
  quantidadeTotal: number; preco: number; qualidade: string | null
  precoProdutor?: number | null; precoMeeiro?: number | null
  descarte: number; nrDoc: string | null
  parceiroId: string | null; percParceiro: number
}
type Fechamento = {
  id: string
  produtor: Produtor
  dataInicio: string; dataFim: string; dataPagamento: string
  combustivel: number; bandejaEmbalagem: number; valesDinheiro: number; creditos: number; debitosAnteriores: number
  status: string; createdAt: string
  colheitas: Colheita[]
  vales: { valor: number }[]
}
type Vale = { id: string; valor: number; data: string; observacao: string | null; fechamentoId: string | null }

function fmtBRL(v: number) { return v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) }
function fmtDate(d: string) { return new Date(d).toLocaleDateString('pt-BR') }

export default function PagamentoDetalheClient() {
  const toast = useToast()
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const [fechamento, setFechamento] = useState<Fechamento | null>(null)
  const [loading, setLoading] = useState(true)
  const [marking, setMarking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [sharing, setSharing] = useState(false)
  const docRef = useRef<HTMLDivElement>(null)
  const [valesProdutor, setValesProdutor] = useState<Vale[]>([])
  const [valesSel, setValesSel] = useState<string[]>([])
  const [savingVales, setSavingVales] = useState(false)

  useEffect(() => {
    fetch(`/api/fechamento/${id}`).then(r => r.json()).then(setFechamento).finally(() => setLoading(false))
  }, [id])

  // Empréstimos que este fechamento pode abater: os que ainda estão em aberto e
  // os que já foram vinculados a ele (para permitir desmarcar).
  const produtorId = fechamento?.produtor.id
  const dataFimFech = fechamento?.dataFim
  useEffect(() => {
    if (!produtorId || !dataFimFech) return
    fetch(`/api/vales?produtorId=${encodeURIComponent(produtorId)}`)
      .then(r => r.json())
      .then((vs: { id: string; valor: string | number; data: string; observacao: string | null; status: string; fechamentoId: string | null }[]) => {
        if (!Array.isArray(vs)) return
        const relevantes = vs
          .filter(v => v.status === 'ABERTO' || v.fechamentoId === id)
          .map(v => ({ id: v.id, valor: Number(v.valor), data: v.data, observacao: v.observacao, fechamentoId: v.fechamentoId }))
        setValesProdutor(relevantes)

        const jaVinculados = relevantes.filter(v => v.fechamentoId === id).map(v => v.id)
        if (jaVinculados.length > 0) { setValesSel(jaVinculados); return }
        // Fechamento sem nenhum vale vinculado: já marca os empréstimos tomados
        // até o fim do período, que é o que deveria ter sido descontado. Fica
        // marcado mas não salvo sozinho — se o produtor tiver mais de um
        // fechamento sem acerto, salvar na abertura faria o primeiro que fosse
        // aberto levar o vale.
        const fim = dataFimFech.slice(0, 10)
        setValesSel(relevantes.filter(v => v.data.slice(0, 10) <= fim).map(v => v.id))
      })
  }, [produtorId, dataFimFech, id])

  async function salvarVales() {
    setSavingVales(true)
    try {
      const res = await fetch(`/api/fechamento/${id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ valeIds: valesSel }),
      })
      if (!res.ok) throw new Error()
      const vinculados = valesProdutor.filter(v => valesSel.includes(v.id))
      setValesProdutor(prev => prev.map(v => ({ ...v, fechamentoId: valesSel.includes(v.id) ? id : null })))
      setFechamento(f => f ? { ...f, vales: vinculados.map(v => ({ valor: v.valor })) } : f)
      toast.success('Abatimento atualizado')
    } catch {
      toast.error('Não foi possível atualizar o abatimento')
    } finally {
      setSavingVales(false)
    }
  }

  if (loading) return <PageSkeleton cards={0} rows={8} />
  if (!fechamento) return <div style={{ padding: 40, color: PINK }}>Fechamento não encontrado.</div>

  const { produtor, colheitas, dataInicio, dataFim, dataPagamento, combustivel, bandejaEmbalagem, valesDinheiro, creditos, debitosAnteriores, status } = fechamento

  const valesVinculados = (fechamento.vales ?? []).reduce((s, v) => s + Number(v.valor), 0)
  const calculo = calcularFechamento(
    colheitas,
    { combustivel, bandejaEmbalagem, valesDinheiro, creditos, debitosAnteriores },
    valesVinculados,
  )
  const totalFaturas = calculo.totalBruto
  const totalDeducoes = calculo.totalDeducoes
  const aReceber = calculo.liquidoTotal

  async function marcarPago() {
    setMarking(true)
    await fetch(`/api/fechamento/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: 'PAGO' }),
    })
    setFechamento(f => f ? { ...f, status: 'PAGO' } : f)
    setMarking(false)
  }

  async function excluir() {
    if (!confirm('Excluir este fechamento?')) return
    setDeleting(true)
    await fetch(`/api/fechamento/${id}`, { method: 'DELETE' })
    router.push('/lavoura/pagamento')
  }

  async function compartilharWhatsApp() {
    if (!docRef.current) return
    setSharing(true)

    // Verificar Web Share API antes de qualquer await (contexto de gesto do usuário)
    const testFile = new File(['t'], 't.png', { type: 'image/png' })
    const useShareAPI = typeof navigator.canShare === 'function' && navigator.canShare({ files: [testFile] })

    // Abrir WhatsApp aqui (antes do await) para não ser bloqueado pelo popup blocker
    let waWindow: Window | null = null
    if (!useShareAPI) {
      const digits = produtor.telefone?.replace(/\D/g, '') ?? ''
      const waPhone = digits ? (digits.startsWith('55') ? digits : '55' + digits) : ''
      const waUrl = waPhone
        ? `https://wa.me/${waPhone}?text=${encodeURIComponent('Segue o comprovante de pagamento')}`
        : 'https://web.whatsapp.com'
      waWindow = window.open(waUrl, '_blank')
    }

    try {
      const html2canvas = (await import('html2canvas-pro')).default
      const canvas = await html2canvas(docRef.current, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
      })
      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('toBlob falhou')), 'image/png')
      })
      const file = new File([blob], `pagamento-${produtor.nome.replace(/\s+/g, '-')}.png`, { type: 'image/png' })

      if (useShareAPI) {
        await navigator.share({ files: [file], title: `Pagamento — ${produtor.nome}` })
        return
      }

      // Baixar o PNG
      const objUrl = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = objUrl
      link.download = file.name
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
      setTimeout(() => URL.revokeObjectURL(objUrl), 1000)
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') {
        waWindow?.close()
        return
      }
      toast.error('Erro ao gerar imagem', e instanceof Error ? e.message : String(e))
    } finally {
      setSharing(false)
    }
  }

  return (
    <div>
      <motion.div
        initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35 }}
        className="flex-header"
      >
        <div>
          <Link href="/lavoura/pagamento" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: '#6b7280', fontSize: 13, textDecoration: 'none', marginBottom: 8 }}>
            <FontAwesomeIcon icon={faChevronLeft} style={{ fontSize: 14 }} /> Pagamentos
          </Link>
          <h1 style={{ fontSize: 26, fontWeight: 700, color: NAVY, margin: 0 }}>Fechamento — {produtor.nome}</h1>
          <p style={{ color: '#6b7280', fontSize: 14, marginTop: 4 }}>{fmtDate(dataInicio)} a {fmtDate(dataFim)}</p>
        </div>
        <div className="header-actions" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <span style={{
            backgroundColor: status === 'PAGO' ? '#f0faf0' : '#fff7ed',
            color: status === 'PAGO' ? GREEN : ORANGE,
            padding: '6px 16px', borderRadius: 20, fontSize: 12, fontWeight: 700,
          }}>{status === 'PAGO' ? 'Pago' : 'Pendente'}</span>

          <motion.button
            onClick={() => window.open(`/imprimir/pagamento/${id}`, '_blank')}
            whileHover={{ scale: 1.04, backgroundColor: '#1e2550', boxShadow: '0 6px 20px rgba(45,53,97,0.4)' }}
            whileTap={{ scale: 0.95 }}
            transition={{ type: 'spring', stiffness: 400, damping: 17 }}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', backgroundColor: NAVY, color: 'white', border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            <FontAwesomeIcon icon={faPrint} style={{ fontSize: 14 }} /> {produtor.parceiros.length > 0 ? 'Produtor' : 'Imprimir / PDF'}
          </motion.button>

          {produtor.parceiros.map((p, i) => (
            <motion.button
              key={p.id}
              onClick={() => window.open(`/imprimir/pagamento/${id}/meeiro?p=${i}`, '_blank')}
              whileHover={{ scale: 1.04, backgroundColor: '#6d28d9', boxShadow: '0 6px 20px rgba(124,58,237,0.4)' }}
              whileTap={{ scale: 0.95 }}
              transition={{ type: 'spring', stiffness: 400, damping: 17 }}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', backgroundColor: '#7c3aed', color: 'white', border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
            >
              <FontAwesomeIcon icon={faPrint} style={{ fontSize: 14 }} /> {p.nome} ({p.percentual}%)
            </motion.button>
          ))}

          <motion.button
            onClick={compartilharWhatsApp} disabled={sharing}
            whileHover={!sharing ? { scale: 1.04, backgroundColor: '#1aa34a', boxShadow: '0 6px 20px rgba(37,211,102,0.4)' } : {}}
            whileTap={!sharing ? { scale: 0.95 } : {}}
            transition={{ type: 'spring', stiffness: 400, damping: 17 }}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', backgroundColor: WA, color: 'white', border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: sharing ? 'not-allowed' : 'pointer', opacity: sharing ? 0.7 : 1 }}
          >
            <FontAwesomeIcon icon={faComment} style={{ fontSize: 14 }} /> {sharing ? 'Gerando...' : 'WhatsApp'}
          </motion.button>

          {status !== 'PAGO' && (
            <motion.button
              onClick={marcarPago} disabled={marking}
              whileHover={!marking ? { scale: 1.04, backgroundColor: '#4aa344', boxShadow: '0 8px 25px rgba(90,185,82,0.45)' } : undefined}
              whileTap={!marking ? { scale: 0.95 } : undefined}
              transition={{ type: 'spring', stiffness: 400, damping: 17 }}
              style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 18px', backgroundColor: GREEN, color: 'white', border: 'none', borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer', opacity: marking ? 0.7 : 1 }}
            >
              <FontAwesomeIcon icon={faCircleCheck} style={{ fontSize: 14 }} /> {marking ? 'Salvando...' : 'Marcar como Pago'}
            </motion.button>
          )}

          <motion.button
            onClick={excluir} disabled={deleting}
            whileHover={!deleting ? { scale: 1.1, backgroundColor: '#ffe0e8', boxShadow: `0 6px 18px ${PINK}30` } : undefined}
            whileTap={!deleting ? { scale: 0.88, rotate: -5 } : undefined}
            transition={{ type: 'spring', stiffness: 450, damping: 15 }}
            style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '9px 14px', backgroundColor: '#fef2f2', color: PINK, border: `1px solid ${PINK}30`, borderRadius: 10, fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            <FontAwesomeIcon icon={faTrash} style={{ fontSize: 14 }} />
          </motion.button>
        </div>
      </motion.div>

      {/* Documento */}
      <motion.div
        ref={docRef}
        initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1, duration: 0.4 }}
        style={{ backgroundColor: 'white', borderRadius: 16, boxShadow: '0 2px 10px rgba(0,0,0,0.07)', overflow: 'hidden' }}
      >
        {/* Cabeçalho do documento */}
        <div style={{ padding: '24px 28px', borderBottom: '2px solid #f3f4f6', background: `linear-gradient(135deg, ${NAVY}08, ${GREEN}06)` }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <h2 style={{ fontSize: 20, fontWeight: 800, color: NAVY, margin: '0 0 4px', textTransform: 'uppercase', letterSpacing: 1 }}>
                Pagamento de Produtores
              </h2>
              <p style={{ fontSize: 13, color: '#6b7280', margin: 0 }}>
                Período: {fmtDate(dataInicio)} a {fmtDate(dataFim)} · Pagamento: {fmtDate(dataPagamento)}
              </p>
            </div>
            <div style={{ textAlign: 'right' }}>
              <p style={{ fontSize: 13, color: '#6b7280', margin: 0 }}>Produtor</p>
              <p style={{ fontSize: 16, fontWeight: 700, color: NAVY, margin: '2px 0 0' }}>{produtor.nome}</p>
              <p style={{ fontSize: 12, color: '#9ca3af', margin: '2px 0 0' }}>CPF: {produtor.cpf}</p>
            </div>
          </div>
        </div>

        {/* Tabela de colheitas */}
        {colheitas.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: '#9ca3af' }}>
            <p>Nenhuma colheita registrada neste período para este produtor.</p>
          </div>
        ) : (
          <div className="table-wrapper">
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead>
                <tr style={{ backgroundColor: '#f9fafb' }}>
                  {['Data', 'Nº Doc', 'Produto / Qualidade', 'Qtd.', 'Descarte', 'Líquido', 'Preço/cx', 'Sub-total'].map(h => (
                    <th key={h} style={{ padding: '11px 16px', textAlign: h === 'Sub-total' ? 'right' : 'left', fontSize: 11, color: '#6b7280', fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.5, whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {colheitas.map((c, i) => {
                  const liquido = c.quantidadeTotal - c.descarte
                  const sub = custoColheita(c)
                  return (
                    <motion.tr key={c.id}
                      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
                      transition={{ delay: 0.1 + i * 0.03 }}
                      style={{ borderBottom: '1px solid #f3f4f6' }}
                    >
                      <td style={{ padding: '12px 16px', fontSize: 13, color: NAVY }}>{fmtDate(c.data)}</td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: '#6b7280' }}>{c.nrDoc ?? '—'}</td>
                      <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: NAVY }}>
                        {c.produto.nome}
                        {c.qualidade && <span style={{ fontSize: 11, color: ORANGE, marginLeft: 6, fontWeight: 700 }}>{c.qualidade}</span>}
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: '#6b7280' }}>{c.quantidadeTotal.toFixed(1)}</td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: PINK }}>{c.descarte > 0 ? c.descarte.toFixed(1) : '—'}</td>
                      <td style={{ padding: '12px 16px', fontSize: 13, fontWeight: 600, color: NAVY }}>{liquido.toFixed(1)}</td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: '#6b7280' }}><PrecoComAcerto c={c} /></td>
                      <td style={{ padding: '12px 16px', fontSize: 14, fontWeight: 700, color: GREEN, textAlign: 'right' }}>{fmtBRL(sub)}</td>
                    </motion.tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* Empréstimos (vales) do produtor. Fechamento salvo sem vincular o vale
            deixava o empréstimo preso em ABERTO — o recibo saía com "Empr. em
            aberto" cheio e "Abatim. emprést." zerado, sem jeito de corrigir a
            não ser excluindo o fechamento. Aqui dá para marcar depois. */}
        {valesProdutor.length > 0 && (
          <div style={{ padding: '20px 28px', borderTop: '2px solid #f3f4f6' }}>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#b45309', textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: 10 }}>
              Empréstimos do produtor
            </div>
            {valesSel.length > 0 && valesVinculados === 0 && (
              <div style={{ background: '#fff7ed', border: '1.5px solid #fed7aa', borderRadius: 10, padding: '10px 14px', marginBottom: 12, fontSize: 12, color: '#92400e' }}>
                Este fechamento ainda não abateu nenhum empréstimo — o recibo sai com
                &quot;Abatim. emprést.&quot; zerado. Confirme abaixo para descontar neste mesmo
                fechamento, sem precisar refazê-lo.
              </div>
            )}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 12 }}>
              {valesProdutor.map(v => (
                <label key={v.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, cursor: 'pointer', fontSize: 13, color: '#374151' }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input
                      type="checkbox"
                      checked={valesSel.includes(v.id)}
                      onChange={e => setValesSel(prev => e.target.checked ? [...prev, v.id] : prev.filter(x => x !== v.id))}
                      style={{ width: 16, height: 16, accentColor: GREEN, cursor: 'pointer' }}
                    />
                    {fmtDate(v.data)}{v.observacao ? ` — ${v.observacao}` : ''}
                  </span>
                  <span style={{ fontWeight: 700, color: '#b45309' }}>{fmtBRL(v.valor)}</span>
                </label>
              ))}
            </div>
            <button
              onClick={salvarVales}
              disabled={savingVales}
              style={{ padding: '8px 18px', background: NAVY, color: '#fff', border: 'none', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: savingVales ? 'wait' : 'pointer', opacity: savingVales ? 0.7 : 1 }}
            >
              {savingVales ? 'Salvando...' : 'Salvar abatimento'}
            </button>
          </div>
        )}

        {/* Resumo financeiro */}
        <div style={{ padding: '20px 28px', borderTop: '2px solid #f3f4f6' }}>
          <div style={{ maxWidth: 360, marginLeft: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0', borderBottom: '1px solid #f3f4f6' }}>
              <span style={{ fontSize: 14, color: '#6b7280' }}>Total Faturas</span>
              <span style={{ fontSize: 14, fontWeight: 600, color: NAVY }}>{fmtBRL(totalFaturas)}</span>
            </div>
            {combustivel > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                <span style={{ fontSize: 13, color: '#6b7280' }}>Combustível</span>
                <span style={{ fontSize: 13, color: ORANGE }}>- {fmtBRL(combustivel)}</span>
              </div>
            )}
            {bandejaEmbalagem > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                <span style={{ fontSize: 13, color: '#6b7280' }}>Bandeja e Embalagens</span>
                <span style={{ fontSize: 13, color: ORANGE }}>- {fmtBRL(bandejaEmbalagem)}</span>
              </div>
            )}
            {valesDinheiro > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                <span style={{ fontSize: 13, color: '#6b7280' }}>Vales Dinheiro</span>
                <span style={{ fontSize: 13, color: PINK }}>- {fmtBRL(valesDinheiro)}</span>
              </div>
            )}
            {creditos > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                <span style={{ fontSize: 13, color: '#6b7280' }}>Créditos (Coleta e Filmagem)</span>
                <span style={{ fontSize: 13, color: PINK }}>- {fmtBRL(creditos)}</span>
              </div>
            )}
            {debitosAnteriores > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                <span style={{ fontSize: 13, color: '#6b7280' }}>Débitos Anteriores</span>
                <span style={{ fontSize: 13, color: PINK }}>- {fmtBRL(debitosAnteriores)}</span>
              </div>
            )}
            {totalDeducoes > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid #f3f4f6', marginTop: 4 }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#6b7280' }}>Total Deduções</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: PINK }}>- {fmtBRL(totalDeducoes)}</span>
              </div>
            )}
            {valesVinculados > 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
                <span style={{ fontSize: 13, fontWeight: 600, color: '#6b7280' }}>Abatimento de Vales (produtor)</span>
                <span style={{ fontSize: 13, fontWeight: 600, color: PINK }}>- {fmtBRL(valesVinculados)}</span>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', backgroundColor: '#f8faff', borderRadius: 10, marginTop: 10, border: '1.5px solid #e0e7ff' }}>
              <span style={{ fontSize: 15, fontWeight: 800, color: NAVY }}>Valor Líquido Total</span>
              <span style={{ fontSize: 20, fontWeight: 800, color: aReceber >= 0 ? GREEN : PINK }}>{fmtBRL(aReceber)}</span>
            </div>
            {calculo.meeiros.length > 0 && (() => {
              const valorProdutor = calculo.produtor.liquido
              return (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#9ca3af', textTransform: 'uppercase', marginBottom: 8 }}>Divisão por Participante</div>
                  {calculo.meeiros.map(m => {
                    const parceiro = produtor.parceiros.find(p => p.id === m.parceiroId)
                    return (
                      <div key={m.parceiroId} style={{ display: 'flex', justifyContent: 'space-between', padding: '5px 0' }}>
                        <span style={{ fontSize: 13, color: '#7c3aed' }}>{parceiro?.nome ?? 'Meeiro'} ({m.caixas} cx)</span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#7c3aed' }}>{fmtBRL(m.liquido)}</span>
                      </div>
                    )
                  })}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', backgroundColor: valorProdutor >= 0 ? '#f0faf0' : '#fff0f3', borderRadius: 10, marginTop: 8, border: `2px solid ${valorProdutor >= 0 ? GREEN : PINK}30` }}>
                    <span style={{ fontSize: 15, fontWeight: 800, color: NAVY }}>{produtor.nome} — A Receber</span>
                    <span style={{ fontSize: 20, fontWeight: 800, color: valorProdutor >= 0 ? GREEN : PINK }}>{fmtBRL(valorProdutor)}</span>
                  </div>
                </div>
              )
            })()}
            {calculo.meeiros.length === 0 && (
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 16px', backgroundColor: aReceber >= 0 ? '#f0faf0' : '#fff0f3', borderRadius: 10, marginTop: 8, border: `2px solid ${aReceber >= 0 ? GREEN : PINK}30` }}>
                <span style={{ fontSize: 16, fontWeight: 800, color: NAVY }}>A Receber</span>
                <span style={{ fontSize: 22, fontWeight: 800, color: aReceber >= 0 ? GREEN : PINK }}>{fmtBRL(aReceber)}</span>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
