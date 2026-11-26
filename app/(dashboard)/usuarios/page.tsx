import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { normalizarPermissoes } from '@/lib/permissoes'
import UsuariosClient from './usuarios-client'

export default async function UsuariosPage() {
  const session = await getSession()
  const usuarios = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true, ativo: true, permissoes: true, createdAt: true },
    orderBy: { name: 'asc' },
  })
  return (
    <UsuariosClient
      meuId={session?.userId ?? ''}
      usuarios={usuarios.map(u => ({ ...u, permissoes: normalizarPermissoes(u.permissoes) }))}
    />
  )
}
