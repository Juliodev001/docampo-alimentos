'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence } from 'motion/react'
import PermissoesEditor from '@/components/permissoes-editor'
import { ABAS_ROCAS, MODULOS, PERFIS_PRONTOS, normalizarPermissoes, type Permissoes } from '@/lib/permissoes'
import Link from 'next/link'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { faUsers, faPlus, faCrown, faHandshake, faBriefcase } from '@fortawesome/free-solid-svg-icons'
import type { IconDefinition } from '@fortawesome/fontawesome-svg-core'
import { formatDate } from '@/lib/utils'

const GREEN = '#5ab952'
const NAVY = '#2d3561'
const PINK = '#e8255a'
const TEAL = '#3d6b6e'

const roleLabel: Record<string, string> = { DONO: 'Administrador', PARCEIRO: 'Parceiro', GERENTE: 'Funcionário' }
const roleColor: Record<string, string> = { DONO: NAVY, PARCEIRO: GREEN, GERENTE: TEAL }
const roleIcon: Record<string, IconDefinition> = { DONO: faCrown, PARCEIRO: faHandshake, GERENTE: faBriefcase }

const lblM: React.CSSProperties = { fontSize: 12, fontWeight: 600, color: NAVY, display: 'block', marginBottom: 6 }
const inpM: React.CSSProperties = { width: '100%', padding: '9px 12px', border: '1.5px solid #e5e7eb', borderRadius: 10, fontSize: 14, color: NAVY, outline: 'none', boxSizing: 'border-box' }

type Usuario = { id: string; name: string | null; email: string; role: string; ativo: boolean; permissoes: Permissoes; createdAt: Date }

// Resumo do acesso mostrado no card de cada usuário.
function resumoAcesso(u: Usuario) {
  if (u.role === 'DONO') return 'Administrador — vê tudo'
  if (u.permissoes === null) return 'Acesso total (menos Usuários)'
  const perfil = PERFIS_PRONTOS.find(p => p.permissoes !== null &&
    JSON.stringify(normalizarPermissoes(p.permissoes)) === JSON.stringify(u.permissoes))
  const telas = MODULOS.filter(m => u.permissoes!.includes(m.chave)).map(m => m.label)
  const abas = ABAS_ROCAS.filter(a => u.permissoes!.includes(`rocas:${a.id}`)).map(a => a.label)
  if (telas.length === 0) return 'Nenhuma tela liberada'
  const texto = telas.map(t => t === 'Controle de Roça' && abas.length > 0 && abas.length < ABAS_ROCAS.length ? `${t} (${abas.join(', ')})` : t).join(', ')
  return perfil ? `${perfil.label}: ${texto}` : texto
}

type Edicao = { id: string; name: string; role: string; ativo: boolean; password: string; permissoes: Permissoes; dono: boolean }

export default function UsuariosClient({ usuarios: iniciais, meuId }: { usuarios: Usuario[]; meuId: string }) {
  const router = useRouter()
  const [usuarios, setUsuarios] = useState<Usuario[]>(iniciais)
  const [edicao, setEdicao] = useState<Edicao | null>(null)
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState('')

  const abrirEdicao = (u: Usuario) => {
    setErro('')
    setEdicao({ id: u.id, name: u.name ?? '', role: u.role, ativo: u.ativo, password: '', permissoes: u.permissoes, dono: u.role === 'DONO' })
  }

  async function salvar() {
    if (!edicao) return
    if (edicao.password && edicao.password.length < 6) { setErro('Senha deve ter pelo menos 6 caracteres'); return }
    setSalvando(true); setErro('')
    const res = await fetch(`/api/usuarios/${edicao.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: edicao.name,
        ativo: edicao.ativo,
        ...(edicao.dono ? {} : { role: edicao.role, permissoes: edicao.permissoes }),
        ...(edicao.password ? { password: edicao.password } : {}),
      }),
    })
    const d = await res.json().catch(() => ({}))
    setSalvando(false)
    if (!res.ok) { setErro(d.error || 'Erro ao salvar'); return }
    setUsuarios(lista => lista.map(u => u.id === d.id ? { ...u, ...d, permissoes: normalizarPermissoes(d.permissoes) } : u))
    setEdicao(null)
    router.refresh()
  }

  const donos = usuarios.filter(u => u.role === 'DONO').length
  const parceiros = usuarios.filter(u => u.role === 'PARCEIRO').length
  const gerentes = usuarios.filter(u => u.role === 'GERENTE').length

  const cards = [
    { label: 'Total', value: usuarios.length, color: NAVY, icon: faUsers as IconDefinition },
    { label: 'Administradores', value: donos, color: NAVY, icon: faCrown as IconDefinition },
    { label: 'Parceiros', value: parceiros, color: GREEN, icon: faHandshake as IconDefinition },
    { label: 'Funcionários', value: gerentes, color: TEAL, icon: faBriefcase as IconDefinition },
  ]

  return (
    <div>
      <motion.div
        initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}
        className="flex-header"
      >
        <div>
          <h1 style={{ fontSize: 26, fontWeight: 700, color: NAVY, margin: 0 }}>Usuários do Sistema</h1>
          <p style={{ color: '#6b7280', fontSize: 14, marginTop: 4 }}>Gerencie o acesso e perfis de cada usuário</p>
        </div>
        <motion.div whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}>
          <Link href="/usuarios/novo" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '10px 20px', backgroundColor: GREEN, color: 'white', borderRadius: 10, textDecoration: 'none', fontSize: 13, fontWeight: 600 }}>
            <FontAwesomeIcon icon={faPlus} style={{ fontSize: 15 }} /> Novo Usuário
          </Link>
        </motion.div>
      </motion.div>

      <div className="kpi-grid-4">
        {cards.map(({ label, value, color, icon }, i) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.08, duration: 0.4, type: 'spring', stiffness: 180 }}
            whileHover={{ y: -3, boxShadow: '0 8px 28px rgba(0,0,0,0.1)' }}
            style={{ backgroundColor: 'white', borderRadius: 14, padding: '20px 22px', boxShadow: '0 2px 8px rgba(0,0,0,0.06)', borderTop: `4px solid ${color}` }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <p style={{ color: '#6b7280', fontSize: 12, margin: 0 }}>{label}</p>
                <motion.p
                  initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
                  transition={{ delay: i * 0.08 + 0.15, type: 'spring', stiffness: 280 }}
                  style={{ color, fontSize: 30, fontWeight: 700, margin: '4px 0 0' }}
                >{value}</motion.p>
              </div>
              <div style={{ backgroundColor: `${color}15`, borderRadius: 10, padding: 9 }}>
                <FontAwesomeIcon icon={icon} style={{ fontSize: 18, color }} />
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))', gap: 14 }}>
        {usuarios.map((u, i) => {
          const color = roleColor[u.role] ?? NAVY
          const roleIconDef = roleIcon[u.role] ?? faUsers
          const initials = (u.name ?? u.email).split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase()
          return (
            <motion.div
              key={u.id}
              initial={{ opacity: 0, y: 20, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.32 + i * 0.07, duration: 0.4, type: 'spring', stiffness: 200 }}
              whileHover={{ y: -4, boxShadow: '0 10px 32px rgba(0,0,0,0.1)' }}
              style={{ backgroundColor: 'white', borderRadius: 16, padding: 22, boxShadow: '0 2px 8px rgba(0,0,0,0.06)', borderLeft: `4px solid ${color}` }}
            >
              <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                <div style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: `${color}20`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                  <span style={{ color, fontWeight: 800, fontSize: 15 }}>{initials}</span>
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p style={{ fontWeight: 700, color: NAVY, fontSize: 15, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.name ?? '—'}</p>
                  <p style={{ color: '#6b7280', fontSize: 12, margin: '2px 0 0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{u.email}</p>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5, flexShrink: 0 }}>
                  <span style={{ display: 'flex', alignItems: 'center', gap: 4, backgroundColor: `${color}15`, color, padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700 }}>
                    <FontAwesomeIcon icon={roleIconDef} style={{ fontSize: 10 }} /> {roleLabel[u.role] ?? u.role}
                  </span>
                  <span style={{ backgroundColor: u.ativo ? '#f0faf0' : '#fef2f2', color: u.ativo ? GREEN : PINK, padding: '2px 8px', borderRadius: 12, fontSize: 10, fontWeight: 600 }}>
                    {u.ativo ? 'Ativo' : 'Inativo'}
                  </span>
                </div>
              </div>
              <div style={{ height: 1, backgroundColor: '#f3f4f6', margin: '14px 0' }} />
              <p style={{ fontSize: 12, color: '#4b5563', margin: '0 0 10px', lineHeight: 1.45 }}>
                <strong style={{ color: NAVY }}>Pode ver:</strong> {resumoAcesso(u)}
              </p>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                <p style={{ fontSize: 11, color: '#9ca3af', margin: 0 }}>Membro desde {formatDate(u.createdAt)}</p>
                <button type="button" onClick={() => abrirEdicao(u)}
                  style={{ padding: '6px 12px', borderRadius: 8, border: `1.5px solid ${NAVY}`, background: 'white', color: NAVY, fontSize: 12, fontWeight: 600, cursor: 'pointer', flexShrink: 0 }}>
                  {u.role === 'DONO' ? 'Editar' : 'Editar acesso'}
                </button>
              </div>
            </motion.div>
          )
        })}
      </div>

      <AnimatePresence>
        {edicao && (
          <motion.div key="modal-usuario" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => !salvando && setEdicao(null)}
            style={{ position: 'fixed', inset: 0, zIndex: 1200, background: 'rgba(0,0,0,0.45)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 16px', overflowY: 'auto' }}>
            <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}
              onClick={e => e.stopPropagation()}
              style={{ background: 'white', borderRadius: 16, padding: 24, width: '100%', maxWidth: 760, boxShadow: '0 20px 60px rgba(0,0,0,0.25)' }}>
              <h2 style={{ fontSize: 18, fontWeight: 700, color: NAVY, margin: '0 0 4px' }}>Editar usuário</h2>
              <p style={{ fontSize: 12, color: '#6b7280', margin: '0 0 18px' }}>
                As mudanças valem na próxima tela que o usuário abrir (ou ao recarregar a página).
              </p>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14, marginBottom: 18 }}>
                <div>
                  <label style={lblM}>Nome</label>
                  <input value={edicao.name} onChange={e => setEdicao({ ...edicao, name: e.target.value })} style={inpM} />
                </div>
                <div>
                  <label style={lblM}>Nova senha (deixe em branco para manter)</label>
                  <input type="password" autoComplete="new-password" value={edicao.password}
                    onChange={e => setEdicao({ ...edicao, password: e.target.value })} placeholder="Mínimo 6 caracteres" style={inpM} />
                </div>
                <div>
                  <label style={lblM}>Situação</label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: NAVY, padding: '9px 0', cursor: edicao.id === meuId ? 'not-allowed' : 'pointer' }}>
                    <input type="checkbox" checked={edicao.ativo} disabled={edicao.id === meuId}
                      onChange={e => setEdicao({ ...edicao, ativo: e.target.checked })}
                      style={{ width: 16, height: 16, accentColor: GREEN }} />
                    {edicao.ativo ? 'Ativo — pode entrar no sistema' : 'Inativo — não consegue entrar'}
                  </label>
                </div>
                {!edicao.dono && (
                  <div>
                    <label style={lblM}>Tipo</label>
                    <select value={edicao.role} onChange={e => setEdicao({ ...edicao, role: e.target.value })} style={inpM}>
                      <option value="GERENTE">Funcionário</option>
                      <option value="PARCEIRO">Parceiro</option>
                    </select>
                  </div>
                )}
              </div>

              {edicao.dono ? (
                <p style={{ fontSize: 13, color: '#6b7280', background: '#f9fafb', borderRadius: 10, padding: '12px 14px', margin: 0 }}>
                  Administrador: sempre vê e usa todas as telas.
                </p>
              ) : (
                <div>
                  <h3 style={{ fontSize: 14, fontWeight: 700, color: NAVY, margin: '0 0 12px' }}>O que este usuário pode ver</h3>
                  <PermissoesEditor value={edicao.permissoes} onChange={v => setEdicao({ ...edicao, permissoes: v })} />
                </div>
              )}

              {erro && <p style={{ color: PINK, fontSize: 13, margin: '14px 0 0' }}>{erro}</p>}
              <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', marginTop: 20 }}>
                <button type="button" onClick={() => setEdicao(null)} disabled={salvando}
                  style={{ padding: '10px 18px', border: '1.5px solid #e5e7eb', borderRadius: 10, background: 'white', color: NAVY, fontSize: 14, cursor: 'pointer' }}>
                  Cancelar
                </button>
                <button type="button" onClick={salvar} disabled={salvando}
                  style={{ padding: '10px 22px', border: 'none', borderRadius: 10, background: GREEN, color: 'white', fontSize: 14, fontWeight: 600, cursor: salvando ? 'not-allowed' : 'pointer', opacity: salvando ? 0.7 : 1 }}>
                  {salvando ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
