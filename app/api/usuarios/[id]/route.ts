import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { normalizarPermissoes } from '@/lib/permissoes'
import { Prisma } from '@/app/generated/prisma/client'
import bcrypt from 'bcryptjs'

const campos = { id: true, name: true, email: true, role: true, ativo: true, permissoes: true, createdAt: true } as const

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const session = await getSession()
  if (!session?.userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (session.role !== 'DONO') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const { id } = await props.params
  const body = await req.json()

  const alvo = await prisma.user.findUnique({ where: { id }, select: { id: true, role: true } })
  if (!alvo) return NextResponse.json({ error: 'Usuário não encontrado' }, { status: 404 })

  const data: Prisma.UserUpdateInput = {}
  if (typeof body.name === 'string' && body.name.trim()) data.name = body.name.trim()
  if (typeof body.ativo === 'boolean') {
    if (id === session.userId && body.ativo === false) {
      return NextResponse.json({ error: 'Você não pode desativar o seu próprio usuário' }, { status: 400 })
    }
    data.ativo = body.ativo
  }
  // O perfil DONO não é dado nem tirado por aqui.
  if (alvo.role !== 'DONO' && (body.role === 'GERENTE' || body.role === 'PARCEIRO')) data.role = body.role
  if ('permissoes' in body && alvo.role !== 'DONO') {
    const perms = normalizarPermissoes(body.permissoes)
    data.permissoes = perms === null ? Prisma.DbNull : perms
  }
  if (body.password) {
    if (String(body.password).length < 6) {
      return NextResponse.json({ error: 'Senha deve ter pelo menos 6 caracteres' }, { status: 400 })
    }
    data.password = await bcrypt.hash(String(body.password), 10)
  }

  const user = await prisma.user.update({ where: { id }, data, select: campos })
  return NextResponse.json(user)
}
