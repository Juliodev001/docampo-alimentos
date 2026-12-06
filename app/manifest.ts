import type { MetadataRoute } from 'next'

// Permite instalar o sistema no celular ("Adicionar à tela inicial") e abrir
// como app, direto no Controle de Roça.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Do Campo Alimentos',
    short_name: 'Do Campo',
    description: 'Sistema de gestão Do Campo Alimentos',
    start_url: '/rocas',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#ffffff',
    theme_color: '#2d3561',
    lang: 'pt-BR',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}
