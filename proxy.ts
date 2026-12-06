import { NextRequest, NextResponse } from 'next/server'
import { decrypt } from '@/lib/session'
import { cookies } from 'next/headers'
import { normalizarPermissoes, podeApi, podeRota, primeiraRota } from '@/lib/permissoes'

// sw.js e o manifest precisam abrir sem login: o navegador os busca sozinho.
const publicRoutes = ['/login', '/api/auth/logout', '/sw.js', '/manifest.webmanifest']

export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname
  const isPublic = publicRoutes.some((r) => path.startsWith(r))

  const cookieStore = await cookies()
  const session = await decrypt(cookieStore.get('session')?.value)

  // Rotas de API: respondem JSON (401/403) em vez de redirecionar. Cada rota
  // ainda faz a sua própria checagem; aqui entra a permissão por usuário.
  if (path.startsWith('/api/')) {
    if (isPublic) return NextResponse.next()
    if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    if (!podeApi(session.role, normalizarPermissoes(session.permissoes), path, req.method)) {
      return NextResponse.json({ error: 'Seu usuário não tem acesso a esta função.' }, { status: 403 })
    }
    return NextResponse.next()
  }

  if (!isPublic && !session?.userId) {
    return NextResponse.redirect(new URL('/login', req.nextUrl))
  }

  if (path === '/login' && session?.userId) {
    return NextResponse.redirect(new URL('/', req.nextUrl))
  }

  // Permissões por usuário: quem não tem acesso a uma tela é mandado para a
  // primeira tela que pode abrir. Roda em toda navegação (inclusive as feitas
  // pelo próprio app), então esconder o menu não é a única barreira.
  if (session?.userId && !isPublic) {
    const permissoes = normalizarPermissoes(session.permissoes)
    if (!podeRota(session.role, permissoes, path)) {
      const destino = primeiraRota(session.role, permissoes)
      const url = new URL(destino === path ? '/sem-acesso' : destino, req.nextUrl)
      return NextResponse.redirect(url)
    }
  }

  // O layout do painel usa o caminho atual para renovar a sessão quando o
  // administrador muda as permissões do usuário.
  const requestHeaders = new Headers(req.headers)
  requestHeaders.set('x-pathname', path + req.nextUrl.search)

  // Headers de segurança (CSP incluída) são aplicados globalmente via
  // headers() em next.config.ts — única fonte de verdade, evita as duas
  // cópias divergirem (foi o que quebrou o WebAssembly do /leitor antes).
  return NextResponse.next({ request: { headers: requestHeaders } })
}

export const config = {
  // Inclui /api: a permissão por usuário também vale para as rotas de dados.
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.png$).*)'],
}
