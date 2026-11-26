// Permissões por usuário.
//
// O DONO (administrador) sempre vê tudo. Para os outros usuários o campo
// User.permissoes diz o que cada um pode abrir:
//   - null           → acesso total (como era antes; vale para usuários antigos)
//   - lista de chaves → só os módulos/abas listados
//
// Este arquivo não usa nada do servidor: é importado pelo proxy, pelas páginas
// e pelos componentes do navegador, então a regra é uma só em todo lugar.

export type Permissoes = string[] | null

export type Modulo = {
  chave: string
  label: string
  /** Rotas cobertas pelo módulo. '/' casa só com a raiz; as demais casam com subrotas. */
  rotas: string[]
  grupo: 'principal' | 'mais'
}

export const MODULOS: Modulo[] = [
  { chave: 'dashboard',       label: 'Dashboard',            rotas: ['/'],                 grupo: 'principal' },
  { chave: 'rocas',           label: 'Controle de Roça',     rotas: ['/rocas'],            grupo: 'principal' },
  { chave: 'demonstrativos',  label: 'Demonstrativos',       rotas: ['/lavoura'],          grupo: 'principal' },
  { chave: 'vales',           label: 'Vales em Dinheiro',    rotas: ['/vales'],            grupo: 'principal' },
  { chave: 'financeiro',      label: 'Financeiro',           rotas: ['/caixa'],            grupo: 'principal' },
  { chave: 'despesas',        label: 'Centro de Despesa',    rotas: ['/compras'],          grupo: 'principal' },
  { chave: 'contas-pagar',    label: 'Contas a Pagar',       rotas: ['/contas-pagar'],     grupo: 'principal' },
  { chave: 'contas-receber',  label: 'Contas a Receber',     rotas: ['/contas-receber'],   grupo: 'principal' },
  { chave: 'pedidos',         label: 'Pedidos',              rotas: ['/pedidos', '/romaneios'], grupo: 'principal' },
  { chave: 'fornecedores',    label: 'Fornecedores',         rotas: ['/fornecedores'],     grupo: 'principal' },
  { chave: 'transportadoras', label: 'Transportadoras',      rotas: ['/transportadoras'],  grupo: 'principal' },
  { chave: 'clientes',        label: 'Clientes',             rotas: ['/clientes'],         grupo: 'principal' },
  { chave: 'produtos',        label: 'Produtos',             rotas: ['/produtos'],         grupo: 'principal' },
  { chave: 'estoque',         label: 'Movimentações',        rotas: ['/estoque'],          grupo: 'principal' },
  { chave: 'avisos',          label: 'Avisos',               rotas: ['/avisos'],           grupo: 'principal' },
  { chave: 'leitor',          label: 'Leitor de Documentos', rotas: ['/leitor'],           grupo: 'mais' },
  { chave: 'produtores',      label: 'Produtores',           rotas: ['/produtores'],       grupo: 'mais' },
  { chave: 'nfe',             label: 'NF-e',                 rotas: ['/nfe'],              grupo: 'mais' },
  { chave: 'producao',        label: 'Produção',             rotas: ['/producao'],         grupo: 'mais' },
  { chave: 'devolucoes',      label: 'Devoluções',           rotas: ['/devolucoes'],       grupo: 'mais' },
  { chave: 'vendas',          label: 'Vendas',               rotas: ['/vendas'],           grupo: 'mais' },
  { chave: 'relatorios',      label: 'Relatórios',           rotas: ['/relatorios'],       grupo: 'mais' },
  { chave: 'configuracoes',   label: 'Configurações',        rotas: ['/configuracoes'],    grupo: 'mais' },
  { chave: 'conexoes',        label: 'Conexões',             rotas: ['/conexoes'],         grupo: 'mais' },
  { chave: 'lgpd',            label: 'LGPD',                 rotas: ['/lgpd'],             grupo: 'mais' },
]

/** Abas do Controle de Roça (ids iguais aos de TABS em rocas-client.tsx). */
export const ABAS_ROCAS: { id: string; label: string }[] = [
  { id: 'dashboard',          label: 'Dashboard' },
  { id: 'produtores',         label: 'Produtores' },
  { id: 'rocas',              label: 'Roças' },
  { id: 'meeiros',            label: 'Meeiros' },
  { id: 'produtos',           label: 'Produtos' },
  { id: 'lancamentos',        label: 'Lançamentos' },
  { id: 'pagamento',          label: 'Pagamento Meeiros' },
  { id: 'pagamento-produtor', label: 'Pagamento Produtor' },
  { id: 'notas',              label: 'Notas de lançamento' },
]

export const chaveAbaRocas = (id: string) => `rocas:${id}`

/** Telas de impressão: abrem se o usuário tiver QUALQUER um dos módulos. */
const ROTAS_IMPRESSAO: { rota: string; modulos: string[] }[] = [
  { rota: '/imprimir/fechamento-meeiro', modulos: ['rocas', 'demonstrativos'] },
  { rota: '/imprimir/meeiro',            modulos: ['rocas', 'demonstrativos'] },
  { rota: '/imprimir/pagamento',         modulos: ['rocas', 'demonstrativos'] },
  { rota: '/imprimir/relatorio-meeiro',  modulos: ['rocas', 'demonstrativos'] },
  { rota: '/imprimir/relatorio-produtor',modulos: ['rocas', 'demonstrativos'] },
  { rota: '/imprimir/relatorio-cliente', modulos: ['clientes', 'contas-receber', 'pedidos', 'relatorios'] },
  { rota: '/imprimir/venda-pdv',         modulos: ['vendas', 'financeiro', 'pedidos'] },
]

/** Rotas que só o DONO abre, mesmo com "acesso total". */
const ROTAS_SO_DONO = ['/usuarios']

const CHAVES_VALIDAS = new Set<string>([
  ...MODULOS.map(m => m.chave),
  ...ABAS_ROCAS.map(a => chaveAbaRocas(a.id)),
])

/** Perfis prontos para o administrador marcar com um clique. */
export const PERFIS_PRONTOS: { id: string; label: string; desc: string; permissoes: Permissoes }[] = [
  {
    id: 'atendente',
    label: 'Atendente',
    desc: 'Só lança produção e notas de lançamento',
    permissoes: ['rocas', chaveAbaRocas('lancamentos'), chaveAbaRocas('notas')],
  },
  {
    id: 'total',
    label: 'Acesso total',
    desc: 'Vê tudo, menos o cadastro de usuários',
    permissoes: null,
  },
]

/** Converte o valor guardado (JSON do banco ou do token) numa lista confiável. */
export function normalizarPermissoes(valor: unknown): Permissoes {
  if (valor === null || valor === undefined) return null
  if (!Array.isArray(valor)) return []
  const vistas = new Set<string>()
  for (const v of valor) {
    if (typeof v === 'string' && CHAVES_VALIDAS.has(v)) vistas.add(v)
  }
  // Ordem fixa: facilita comparar duas listas.
  return [...CHAVES_VALIDAS].filter(c => vistas.has(c))
}

export function ehAcessoTotal(role: string | undefined, permissoes: Permissoes | undefined) {
  return role === 'DONO' || permissoes === null || permissoes === undefined
}

export function podeModulo(role: string | undefined, permissoes: Permissoes | undefined, chave: string) {
  if (ehAcessoTotal(role, permissoes)) return true
  return (permissoes as string[]).includes(chave)
}

const casaRota = (path: string, rota: string) =>
  rota === '/' ? path === '/' : path === rota || path.startsWith(rota + '/')

/** O usuário pode abrir esta rota? Rotas que não pertencem a nenhum módulo ficam liberadas. */
export function podeRota(role: string | undefined, permissoes: Permissoes | undefined, path: string) {
  if (role === 'DONO') return true
  if (ROTAS_SO_DONO.some(r => casaRota(path, r))) return false
  if (ehAcessoTotal(role, permissoes)) return true

  const impressao = ROTAS_IMPRESSAO.find(r => casaRota(path, r.rota))
  if (impressao) return impressao.modulos.some(m => podeModulo(role, permissoes, m))

  const modulo = MODULOS.find(m => m.rotas.some(r => casaRota(path, r)))
  if (!modulo) return true
  return podeModulo(role, permissoes, modulo.chave)
}

/** Abas do Controle de Roça liberadas. Módulo marcado sem nenhuma aba = todas as abas. */
export function abasRocasPermitidas(role: string | undefined, permissoes: Permissoes | undefined): string[] {
  const todas = ABAS_ROCAS.map(a => a.id)
  if (ehAcessoTotal(role, permissoes)) return todas
  if (!podeModulo(role, permissoes, 'rocas')) return []
  const marcadas = todas.filter(id => (permissoes as string[]).includes(chaveAbaRocas(id)))
  return marcadas.length > 0 ? marcadas : todas
}

/** Primeira tela que o usuário pode abrir (para onde vai depois do login). */
export function primeiraRota(role: string | undefined, permissoes: Permissoes | undefined) {
  if (podeRota(role, permissoes, '/')) return '/'
  const m = MODULOS.find(mod => podeModulo(role, permissoes, mod.chave))
  return m ? m.rotas[0] : '/sem-acesso'
}

/** Mesmo conteúdo? (para saber se o token da sessão ficou desatualizado) */
export function mesmasPermissoes(a: Permissoes | undefined, b: Permissoes | undefined) {
  return JSON.stringify(normalizarPermissoes(a)) === JSON.stringify(normalizarPermissoes(b))
}
