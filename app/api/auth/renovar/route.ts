import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { createSession, deleteSession, getSession } from '@/lib/session'
import { normalizarPermissoes } from '@/lib/permissoes'

// Reemite o cookie de sessão com o perfil e as permissões atuais do banco.
// O layout do painel manda o usuário para cá quando percebe que o
// administrador mudou o acesso dele (ou o desativou) — assim a mudança vale
// sem precisar sair e entrar de novo.
export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.redirect(new URL('/login', req.nextUrl))

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, name: true, email: true, role: true, ativo: true, permissoes: true },
  })
  if (!user || !user.ativo) {
    await deleteSession()
    return NextResponse.redirect(new URL('/login', req.nextUrl))
  }

  await createSession(
    user.id, user.name, user.email, user.role,
    session.lembrar ?? true,
    normalizarPermissoes(user.permissoes),
  )

  // Só caminhos internos (evita redirecionar para outro site).
  const next = req.nextUrl.searchParams.get('next') ?? '/'
  const destino = next.startsWith('/') && !next.startsWith('//') && !next.startsWith('/api/') ? next : '/'
  return NextResponse.redirect(new URL(destino, req.nextUrl))
}
