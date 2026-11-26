'use client'
import { ABAS_ROCAS, MODULOS, PERFIS_PRONTOS, chaveAbaRocas, normalizarPermissoes, type Permissoes } from '@/lib/permissoes'

const NAVY = '#2d3561'
const GREEN = '#5ab952'

// Escolha do que um usuário pode ver: perfis prontos (Atendente, Acesso total)
// ou marcação livre de cada módulo do menu e de cada aba do Controle de Roça.
export default function PermissoesEditor({
  value, onChange,
}: { value: Permissoes; onChange: (v: Permissoes) => void }) {
  const total = value === null
  const marcadas = new Set(value ?? [])

  const perfilAtual = PERFIS_PRONTOS.find(p =>
    JSON.stringify(normalizarPermissoes(p.permissoes)) === JSON.stringify(normalizarPermissoes(value)),
  )?.id ?? 'personalizado'

  const alternar = (chave: string) => {
    const novo = new Set(marcadas)
    if (novo.has(chave)) {
      novo.delete(chave)
      // Tirou o Controle de Roça: tira as abas junto.
      if (chave === 'rocas') ABAS_ROCAS.forEach(a => novo.delete(chaveAbaRocas(a.id)))
    } else {
      novo.add(chave)
      // Marcou uma aba: o módulo precisa estar marcado.
      if (chave.startsWith('rocas:')) novo.add('rocas')
      // Marcou o módulo: começa com todas as abas, o admin desmarca o que não quiser.
      if (chave === 'rocas' && !ABAS_ROCAS.some(a => novo.has(chaveAbaRocas(a.id)))) {
        ABAS_ROCAS.forEach(a => novo.add(chaveAbaRocas(a.id)))
      }
    }
    onChange(normalizarPermissoes([...novo]))
  }

  const caixa = (chave: string, label: string, recuo = false) => (
    <label key={chave} style={{
      display: 'flex', alignItems: 'center', gap: 8, padding: '7px 10px', borderRadius: 8,
      border: `1.5px solid ${marcadas.has(chave) ? GREEN : '#e5e7eb'}`,
      backgroundColor: marcadas.has(chave) ? '#f0faf0' : 'white',
      cursor: 'pointer', fontSize: 13, color: NAVY, marginLeft: recuo ? 18 : 0,
    }}>
      <input type="checkbox" checked={marcadas.has(chave)} onChange={() => alternar(chave)}
        style={{ width: 16, height: 16, accentColor: GREEN, cursor: 'pointer', flexShrink: 0 }} />
      {label}
    </label>
  )

  const grupo = (titulo: string, g: 'principal' | 'mais') => (
    <div>
      <p style={{ fontSize: 11, fontWeight: 700, color: '#9ca3af', letterSpacing: '0.6px', textTransform: 'uppercase', margin: '0 0 8px' }}>{titulo}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))', gap: 8 }}>
        {MODULOS.filter(m => m.grupo === g).map(m => (
          m.chave === 'rocas' ? (
            <div key={m.chave} style={{ gridColumn: '1 / -1', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {caixa(m.chave, m.label)}
              {marcadas.has('rocas') && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(170px, 1fr))', gap: 6 }}>
                  {ABAS_ROCAS.map(a => caixa(chaveAbaRocas(a.id), a.label, true))}
                </div>
              )}
            </div>
          ) : caixa(m.chave, m.label)
        ))}
      </div>
    </div>
  )

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {[...PERFIS_PRONTOS, { id: 'personalizado', label: 'Personalizado', desc: 'Escolha tela por tela', permissoes: [] as Permissoes }].map(p => {
          const ativo = perfilAtual === p.id
          return (
            <button key={p.id} type="button"
              onClick={() => {
                if (p.id === 'personalizado') { if (total) onChange([]) }
                else onChange(p.permissoes === null ? null : [...p.permissoes])
              }}
              style={{
                flex: '1 1 150px', textAlign: 'left', padding: '10px 14px', borderRadius: 10, cursor: 'pointer',
                border: `2px solid ${ativo ? NAVY : '#e5e7eb'}`, backgroundColor: ativo ? '#eef0f8' : 'white',
              }}>
              <span style={{ display: 'block', fontWeight: 700, fontSize: 13, color: NAVY }}>{p.label}</span>
              <span style={{ display: 'block', fontSize: 11, color: '#6b7280', marginTop: 2 }}>{p.desc}</span>
            </button>
          )
        })}
      </div>

      {total ? (
        <p style={{ margin: 0, fontSize: 13, color: '#6b7280', backgroundColor: '#f9fafb', borderRadius: 10, padding: '12px 14px' }}>
          Este usuário verá todas as telas do sistema, menos o cadastro de usuários (exclusivo do administrador).
        </p>
      ) : (
        <>
          <p style={{ margin: 0, fontSize: 12, color: '#6b7280' }}>
            Marque só o que a pessoa pode ver e usar. O que ficar desmarcado some do menu dela e não abre nem pelo endereço.
          </p>
          {grupo('Menu principal', 'principal')}
          {grupo('Mais', 'mais')}
          {marcadas.size === 0 && (
            <p style={{ margin: 0, fontSize: 12, color: '#e8255a' }}>Nenhuma tela marcada — o usuário vai entrar e não verá nada.</p>
          )}
        </>
      )}
    </div>
  )
}
