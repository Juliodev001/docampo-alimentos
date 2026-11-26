import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { normalizarPermissoes } from '@/lib/permissoes'
import bcrypt from 'bcryptjs'

const campos = { id: true, name: true, email: true, role: true, ativo: true, permissoes: true, createdAt: true } as const

export async function GET() {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (session.role !== 'DONO') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const usuarios = await prisma.user.findMany({ select: campos, orderBy: { name: 'asc' } })
  return NextResponse.json(usuarios)
}

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (session.role !== 'DONO') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { name, email, password, role, permissoes } = await req.json()
  if (!name || !email || !password) return NextResponse.json({ error: 'Nome, e-mail e senha obrigatórios' }, { status: 400 })
  if (String(password).length < 6) return NextResponse.json({ error: 'Senha deve ter pelo menos 6 caracteres' }, { status: 400 })
  const emailLimpo = String(email).trim().toLowerCase()
  const existing = await prisma.user.findUnique({ where: { email: emailLimpo } })
  if (existing) return NextResponse.json({ error: 'E-mail já cadastrado' }, { status: 409 })
  const hashed = await bcrypt.hash(String(password), 10)
  // Apenas DONO pode criar — e nunca cria outro DONO via API
  const safeRole = role === 'PARCEIRO' ? 'PARCEIRO' : 'GERENTE'
  const perms = normalizarPermissoes(permissoes)
  const user = await prisma.user.create({
    data: {
      name: String(name).trim(),
      email: emailLimpo,
      password: hashed,
      role: safeRole,
      // null (acesso total) precisa ir como DbNull no campo Json
      ...(perms === null ? {} : { permissoes: perms }),
    },
    select: campos,
  })
  return NextResponse.json(user, { status: 201 })
}
