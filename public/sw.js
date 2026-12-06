/*
 * Service worker do Do Campo — deixa o Controle de Roça abrir sem internet.
 *
 * - Arquivos do sistema (/_next/static, ícones): guardados na primeira vez e
 *   servidos do aparelho depois (eles nunca mudam de conteúdo no mesmo nome).
 * - Páginas do Controle de Roça: busca na internet primeiro; sem sinal, abre a
 *   última versão guardada.
 * - Nada que grava dados passa por aqui: os lançamentos feitos sem sinal ficam
 *   na fila do próprio app (rocas/fila-offline.ts) e são enviados quando volta.
 *
 * Mudou a estratégia? Troque a VERSAO para descartar o que estava guardado.
 */
const VERSAO = 'docampo-v1'
const ESTATICO = `${VERSAO}-estatico`
const PAGINAS = `${VERSAO}-paginas`

self.addEventListener('install', () => self.skipWaiting())

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((chaves) => Promise.all(chaves.filter((k) => !k.startsWith(VERSAO)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return

  if (url.pathname.startsWith('/_next/static/') || /\.(png|svg|ico|woff2?)$/.test(url.pathname)) {
    event.respondWith(
      caches.open(ESTATICO).then(async (cache) => {
        const guardado = await cache.match(req)
        if (guardado) return guardado
        const res = await fetch(req)
        if (res.ok) cache.put(req, res.clone())
        return res
      }),
    )
    return
  }

  if (req.mode === 'navigate' && url.pathname.startsWith('/rocas')) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok && !res.redirected) {
            const copia = res.clone()
            caches.open(PAGINAS).then((cache) => cache.put(url.pathname, copia))
          }
          return res
        })
        .catch(async () => {
          const cache = await caches.open(PAGINAS)
          return (await cache.match(url.pathname)) || (await cache.match('/rocas')) || Response.error()
        }),
    )
  }
})
