import type { Metadata, Viewport } from 'next'
import { Geist } from 'next/font/google'
import './globals.css'
import RegistrarSW from '@/components/registrar-sw'

const geist = Geist({ subsets: ['latin'], variable: '--font-geist-sans' })

export const metadata: Metadata = {
  title: 'Do Campo Alimentos',
  description: 'Sistema de gestão para Do Campo Alimentos',
  icons: { icon: '/logo.png', apple: '/apple-icon.png' },
  // Instalado no celular, abre como app (sem a barra do navegador).
  appleWebApp: { capable: true, title: 'Do Campo', statusBarStyle: 'default' },
}

export const viewport: Viewport = {
  themeColor: '#2d3561',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${geist.variable} h-full`}>
      <body className="min-h-full">
        {children}
        <RegistrarSW />
      </body>
    </html>
  )
}
