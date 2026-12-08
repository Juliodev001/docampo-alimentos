'use client'
import { useActionState, useState, useSyncExternalStore } from 'react'
import Image from 'next/image'
import { motion } from 'motion/react'
import { login } from '@/app/actions/auth'

// Cores da logo
const NAVY = '#2E2F6B'
const PINK = '#D61F57'
const GREEN = '#16a34a'

function saudacao() {
  const h = new Date().getHours()
  if (h < 12) return 'Bom dia'
  if (h < 18) return 'Boa tarde'
  return 'Boa noite'
}
const semAssinatura = () => () => {}

// Ícones em SVG próprio: aparecem certos já no primeiro carregamento, sem esperar o JavaScript.
type IconeProps = { d: string; size?: number; className?: string }
function Icone({ d, size = 18, className }: IconeProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  )
}
const I_EMAIL = 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM3 7l9 6 9-6'
const I_CADEADO = 'M6 11h12a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2zM8 11V7a4 4 0 0 1 8 0v4'
const I_OLHO = 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'
const I_OLHO_FECHADO = 'M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 3.9M6.6 6.6A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 5.4-1.6M9.9 9.9a3 3 0 0 0 4.2 4.2'
const I_SETA = 'M5 12h14M13 6l6 6-6 6'
const I_CELULAR = 'M8.5 2h7A2.5 2.5 0 0 1 18 4.5v15a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 6 19.5v-15A2.5 2.5 0 0 1 8.5 2zM11 18h2'
const I_CARREGANDO = 'M12 3a9 9 0 1 0 9 9'

// Mobile primeiro: o estilo base é o do celular; telas largas ganham a vitrine ao lado.
const CSS = `
.lg-root{position:relative;min-height:100vh;min-height:100dvh;overflow:hidden;background:#1b2142;color:#1f2937;
  display:flex;flex-direction:column;align-items:center;gap:20px;padding:28px 16px 24px;box-sizing:border-box;
  font-family:var(--font-geist-sans),Inter,system-ui,sans-serif}
.lg-fundo{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}
.lg-esq{position:relative;width:100%;max-width:440px;display:flex;flex-direction:column;align-items:center;text-align:center}
.lg-logo{width:150px;height:auto}
.lg-selo{margin:16px 0 0;display:inline-flex;align-items:center;gap:8px;padding:6px 12px;border-radius:999px;
  background:rgba(134,239,172,.12);border:1px solid rgba(134,239,172,.3);color:#86efac;font-size:12px;font-weight:600}
.lg-selo i{width:8px;height:8px;border-radius:50%;background:#4ade80}
.lg-titulo{margin:12px 0 0;font-size:26px;line-height:1.12;font-weight:800;letter-spacing:-.02em;color:#fff}
.lg-titulo span{color:#7fd162}
.lg-sub,.lg-vitrine{display:none}
.lg-card{position:relative;width:100%;max-width:440px;box-sizing:border-box;background:#fff;border-radius:24px;
  padding:26px 20px 20px;display:flex;flex-direction:column;gap:16px;box-shadow:0 24px 60px rgba(0,0,0,.4)}
.lg-ola{display:flex;align-items:center;gap:12px}
.lg-sol{width:42px;height:42px;flex-shrink:0;border-radius:50%;background:#fde4ec;display:flex;align-items:center;justify-content:center}
.lg-ola p{margin:0;font-size:13px;color:#5b6170}
.lg-ola h1{margin:0;font-size:23px;font-weight:800;color:${NAVY};letter-spacing:-.01em}
.lg-form{display:flex;flex-direction:column;gap:14px}
.lg-campo{display:flex;flex-direction:column;gap:6px}
.lg-campo label{font-size:13px;font-weight:600;color:#1f2937}
.lg-input{display:flex;align-items:center;gap:10px;height:52px;padding:0 6px 0 14px;box-sizing:border-box;background:#F5F6FA;
  border:1.5px solid #e5e7eb;border-radius:14px;color:#6b7280;transition:border-color .15s,box-shadow .15s,background .15s}
.lg-input:focus-within{background:#fff;border-color:${NAVY};box-shadow:0 0 0 4px rgba(46,47,107,.12)}
.lg-input input{flex:1;min-width:0;border:0;outline:0;background:transparent;font-size:16px;font-family:inherit;color:${NAVY}}
.lg-olho{width:40px;height:40px;border:0;background:none;cursor:pointer;color:#6b7280;display:flex;align-items:center;justify-content:center;border-radius:10px}
.lg-linha{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
.lg-lembrar{display:flex;align-items:center;gap:8px;font-size:14px;color:#374151;cursor:pointer;user-select:none}
.lg-lembrar input{width:18px;height:18px;accent-color:${GREEN};cursor:pointer}
.lg-esqueci{border:0;background:none;padding:6px 0;font-weight:600;font-size:13px;font-family:inherit;color:#15803d;cursor:pointer}
.lg-dica{margin:0;font-size:13px;color:#1e3a8a;background:#eef2ff;border-radius:10px;padding:10px 12px}
.lg-erro{margin:0;color:${PINK};font-size:13px;background:#fff0f3;padding:10px 14px;border-radius:10px;border:1px solid #f6c1d0}
.lg-entrar{height:54px;border:0;border-radius:14px;background:${GREEN};color:#fff;font-weight:700;font-size:16px;font-family:inherit;cursor:pointer;
  display:flex;align-items:center;justify-content:center;gap:8px;box-shadow:0 10px 24px rgba(22,163,74,.35);transition:background .15s}
.lg-entrar:hover{background:#15803d}
.lg-entrar:disabled{opacity:.75;cursor:not-allowed}
.lg-rodape{display:flex;flex-direction:column;gap:10px;margin-top:4px}
.lg-app{display:flex;align-items:center;gap:12px;padding:12px 14px;border-radius:14px;background:#F5F6FA}
.lg-app span{width:36px;height:36px;flex-shrink:0;border-radius:10px;background:${NAVY};color:#fff;display:flex;align-items:center;justify-content:center}
.lg-app b{display:block;font-size:13px;color:${NAVY}}
.lg-app small{display:block;font-size:12px;color:#5b6170;margin-top:1px}
.lg-lgpd{margin:0;font-size:12px;color:#6b7280;text-align:center}
.lg-lgpd a{color:#15803d;font-weight:600;text-decoration:none}

@media (min-width:1024px){
  .lg-root{display:grid;grid-template-columns:minmax(0,1fr) 470px;align-items:stretch;gap:48px;padding:40px 64px}
  .lg-esq{max-width:620px;align-items:flex-start;text-align:left}
  .lg-logo{width:180px;margin:0 0 auto -10px}
  .lg-selo{margin-top:24px}
  .lg-titulo{margin-top:18px;font-size:44px;line-height:1.08;letter-spacing:-.025em}
  .lg-sub{display:block;margin:16px 0 auto;font-size:17px;line-height:1.5;color:#c7cbe3;max-width:460px}
  .lg-card{max-width:none;align-self:center;min-height:min(680px,calc(100vh - 80px));border-radius:28px;padding:48px 48px 32px;gap:18px}
  .lg-ola h1{font-size:26px}
  .lg-rodape{margin-top:auto}
}
@media (min-width:1280px){
  .lg-titulo{font-size:48px}
  .lg-sub{margin-bottom:0}
  .lg-vitrine{display:block;position:relative;width:560px;height:300px;margin:40px 0 auto}
}
@media (min-width:1280px) and (max-height:780px){
  .lg-root{padding:28px 56px}
  .lg-logo{width:140px}
  .lg-titulo{font-size:40px}
  .lg-vitrine{height:225px;margin-top:24px;transform:scale(.75);transform-origin:top left}
  .lg-card{padding:32px 40px 24px;gap:14px;min-height:0}
}
@media (min-width:1024px) and (max-height:620px){
  .lg-vitrine{display:none}
  .lg-sub{margin-bottom:auto}
}
.lg-cartao{position:absolute;background:#fff;border-radius:18px;padding:16px 18px;box-shadow:0 24px 48px rgba(0,0,0,.35);box-sizing:border-box}
`

export default function LoginPage() {
  const [state, action, pending] = useActionState(login, undefined)
  const [showPassword, setShowPassword] = useState(false)
  const [verDica, setVerDica] = useState(false)
  const ola = useSyncExternalStore(semAssinatura, saudacao, () => 'Olá')

  return (
    <div className="lg-root">
      <style>{CSS}</style>

      <svg className="lg-fundo" aria-hidden="true" preserveAspectRatio="xMidYMid slice" viewBox="0 0 1280 800">
        <defs>
          <pattern id="lg-pontos" width="28" height="28" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.4" fill="#3a4377" /></pattern>
          <radialGradient id="lg-verde" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#69BC50" stopOpacity="0.32" /><stop offset="1" stopColor="#69BC50" stopOpacity="0" /></radialGradient>
          <radialGradient id="lg-rosa" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stopColor="#EA275F" stopOpacity="0.3" /><stop offset="1" stopColor="#EA275F" stopOpacity="0" /></radialGradient>
        </defs>
        <rect width="1280" height="800" fill="url(#lg-pontos)" />
        <circle cx="300" cy="620" r="360" fill="url(#lg-verde)" />
        <circle cx="640" cy="120" r="260" fill="url(#lg-rosa)" />
      </svg>

      <section className="lg-esq">
        <Image src="/logo-do-campo.png" alt="Do Campo Alimentos" width={480} height={288} priority className="lg-logo" />
        <p className="lg-selo"><i />Funciona até sem sinal na roça</p>
        <p className="lg-titulo">Da roça ao caixa,<br /><span>tudo num lugar só.</span></p>
        <p className="lg-sub">Lançamentos, vendas, estoque e pagamentos de produtores e meeiros, do escritório ao celular.</p>

        <div className="lg-vitrine" aria-hidden="true">
          <motion.div className="lg-cartao" style={{ left: 0, top: 22, width: 300, rotate: -3 }}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.15 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: NAVY }}>Lançado hoje</p>
              <span style={{ fontSize: 11, fontWeight: 600, color: '#15803d', background: '#dcfce7', borderRadius: 999, padding: '3px 8px' }}>Sincronizado</span>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              {[['Caixas', '64', NAVY, 20], ['Lançam.', '4', NAVY, 20], ['Valor', 'R$ 1.024', '#15803d', 17]].map(([r, v, c, f]) => (
                <div key={r as string} style={{ flex: r === 'Valor' ? 1.3 : 1, background: '#F3F4F8', borderRadius: 10, padding: '8px 10px' }}>
                  <p style={{ margin: 0, fontSize: 11, color: '#5b6170' }}>{r}</p>
                  <p style={{ margin: '2px 0 0', fontSize: f as number, fontWeight: 800, color: c as string }}>{v}</p>
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12, paddingTop: 12, borderTop: '1px solid #eef0f4' }}>
              <div style={{ width: 36, height: 36, borderRadius: 9, background: '#eef7ee', color: '#15803d', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 800 }}>20</div>
              <div style={{ flex: 1 }}>
                <p style={{ margin: 0, fontSize: 13, fontWeight: 700 }}>Carlos</p>
                <p style={{ margin: '1px 0 0', fontSize: 11, color: '#5b6170' }}>Morango · 14:32</p>
              </div>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#15803d' }}>R$ 320</span>
            </div>
          </motion.div>

          <motion.div className="lg-cartao" style={{ left: 266, top: 84, width: 270, rotate: 2.5 }}
            initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.3 }}>
            <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: NAVY }}>Morango · entrou × vendido</p>
            <div style={{ display: 'flex', alignItems: 'flex-end', gap: 9, height: 86, marginTop: 12, borderBottom: '1px solid #e5e7eb' }}>
              {[[52, 44], [64, 60], [46, 40], [78, 70], [58, 55], [70, 62]].map(([a, b], i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'flex-end', gap: 2 }}>
                  <span style={{ width: 11, height: a, background: NAVY, borderRadius: '3px 3px 0 0' }} />
                  <span style={{ width: 11, height: b, background: '#4ade80', borderRadius: '3px 3px 0 0' }} />
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 14, marginTop: 8, fontSize: 11, color: '#5b6170' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: NAVY }} />Entrou</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 5 }}><span style={{ width: 8, height: 8, borderRadius: 2, background: '#4ade80' }} />Vendido</span>
            </div>
          </motion.div>

          <motion.div style={{ position: 'absolute', left: 406, top: 0, rotate: -2, whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', gap: 10, background: '#dcf8c6', borderRadius: '14px 14px 14px 4px', padding: '10px 14px', boxShadow: '0 16px 32px rgba(0,0,0,.3)' }}
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.4, delay: 0.5 }}>
            <span style={{ width: 30, height: 30, borderRadius: '50%', background: '#25d366', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12a9 9 0 0 1-13.5 7.8L3 21l1.2-4.5A9 9 0 1 1 21 12z" /></svg>
            </span>
            <div>
              <p style={{ margin: 0, fontSize: 12, fontWeight: 700, color: '#14532d' }}>Relatório enviado</p>
              <p style={{ margin: '1px 0 0', fontSize: 11, color: '#166534' }}>Imagem para o meeiro · 18:05</p>
            </div>
          </motion.div>
        </div>
      </section>

      <motion.div className="lg-card"
        initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }}>
        <div className="lg-ola">
          <span className="lg-sol" aria-hidden="true">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#c81e52" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="4" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" /></svg>
          </span>
          <div>
            <p suppressHydrationWarning>{ola}</p>
            <h1>Acesse sua conta</h1>
          </div>
        </div>

        <form action={action} className="lg-form">
          <div className="lg-campo">
            <label htmlFor="lg-email">E-mail</label>
            <div className="lg-input">
              <Icone d={I_EMAIL} />
              <input id="lg-email" name="email" type="email" required autoComplete="email" placeholder="seu@email.com" />
            </div>
          </div>

          <div className="lg-campo">
            <label htmlFor="lg-senha">Senha</label>
            <div className="lg-input">
              <Icone d={I_CADEADO} />
              <input id="lg-senha" name="password" type={showPassword ? 'text' : 'password'} required autoComplete="current-password" placeholder="••••••••" />
              <button type="button" className="lg-olho" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}>
                <Icone d={showPassword ? I_OLHO_FECHADO : I_OLHO} />
              </button>
            </div>
          </div>

          <div className="lg-linha">
            <label className="lg-lembrar">
              <input name="lembrar" type="checkbox" defaultChecked />
              Manter conectado
            </label>
            <button type="button" className="lg-esqueci" onClick={() => setVerDica(v => !v)} aria-expanded={verDica}>
              Esqueci a senha
            </button>
          </div>

          {verDica && (
            <p className="lg-dica">Peça ao administrador para criar uma senha nova em <b>Usuários</b>.</p>
          )}

          {state?.error && (
            <motion.p className="lg-erro" role="alert" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}>
              {state.error}
            </motion.p>
          )}

          <button type="submit" className="lg-entrar" disabled={pending}>
            {pending
              ? <><Icone d={I_CARREGANDO} className="animate-spin" />Entrando...</>
              : <>Entrar<Icone d={I_SETA} /></>}
          </button>
        </form>

        <div className="lg-rodape">
          <div className="lg-app">
            <span><Icone d={I_CELULAR} /></span>
            <div>
              <b>Use no celular como aplicativo</b>
              <small>No navegador: menu › Adicionar à tela inicial</small>
            </div>
          </div>
          <p className="lg-lgpd">
            Ao acessar, você concorda com nossa{' '}
            <a href="/politica-de-privacidade" target="_blank">Política de Privacidade</a> (LGPD).
          </p>
        </div>
      </motion.div>
    </div>
  )
}
