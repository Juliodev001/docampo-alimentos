'use client'
import { useEffect } from 'react'

// Registra o service worker (public/sw.js) em produção. O navegador só aceita
// service worker em HTTPS (ou localhost): pelo endereço http com IP ele não
// registra, e o sistema segue funcionando normalmente, só sem abrir offline.
export default function RegistrarSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return
    if (!('serviceWorker' in navigator) || !window.isSecureContext) return
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  }, [])
  return null
}
