import { redirect } from 'next/navigation'
import { headers } from 'next/headers'
import { getSession } from '@/lib/session'
import { prisma } from '@/lib/prisma'
import { mesmasPermissoes, normalizarPermissoes } from '@/lib/permissoes'
import Sidebar from '@/components/sidebar'
import TopBar from '@/components/topbar'
import { ToastProvider } from '@/components/toast'
import AvisoContasVencidas from '@/components/aviso-contas-vencidas'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession()
  if (!session?.userId) redirect('/login')

  // Confere o usuário no banco: se o administrador mudou o perfil, as
  // permissões ou desativou a conta, renova (ou encerra) a sessão.
  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { role: true, ativo: true, permissoes: true },
  })
  const desatualizada = !user || !user.ativo || user.role !== session.role ||
    (user.role !== 'DONO' && !mesmasPermissoes(normalizarPermissoes(user.permissoes), normalizarPermissoes(session.permissoes)))
  if (!user || desatualizada) {
    const atual = (await headers()).get('x-pathname') ?? '/'
    redirect(`/api/auth/renovar?next=${encodeURIComponent(atual)}`)
  }

  return (
    <ToastProvider>
      <Sidebar
        userEmail={session.email}
        userName={session.name ?? undefined}
        userRole={session.role}
        permissoes={user.role === 'DONO' ? null : normalizarPermissoes(user.permissoes)}
      />
      <AvisoContasVencidas />
      <div className="dashboard-content">
        <TopBar />
        <main className="dashboard-main">
          {children}
        </main>
      </div>
    </ToastProvider>
  )
}
