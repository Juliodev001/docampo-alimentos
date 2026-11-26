import { NextRequest, NextResponse } from 'next/server'
import { decrypt } from '@/lib/session'
import { cookies } from 'next/headers'
import { normalizarPermissoes, podeRota, primeiraRota } from '@/lib/permissoes'

const publicRoutes = ['/login', '/api/auth/logout']

export default async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname
  const isPublic = publicRoutes.some((r) => path.startsWith(r))

  const cookieStore = await cookies()
  const session = await decrypt(cookieStore.get('session')?.value)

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
  matcher: ['/((?!api|_next/static|_next/image|favicon.ico|.*\\.png$).*)'],
}
