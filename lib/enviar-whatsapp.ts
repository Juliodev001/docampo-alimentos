/**
 * Envio de recibo pelo WhatsApp, a partir da tela de impressão.
 *
 * No celular usa o "Compartilhar" do aparelho: a imagem do recibo já vai
 * anexada e a pessoa só escolhe o WhatsApp e o contato. No computador, onde o
 * navegador não compartilha arquivo, a imagem é baixada e a conversa do
 * produtor/meeiro abre direto no WhatsApp (pelo telefone do cadastro) para
 * anexar.
 */

/** Telefone do cadastro no formato do WhatsApp (55 + DDD + número), ou null. */
export function numeroWhatsApp(telefone?: string | null): string | null {
  const d = (telefone ?? '').replace(/\D/g, '')
  if (d.length === 10 || d.length === 11) return `55${d}`
  if ((d.length === 12 || d.length === 13) && d.startsWith('55')) return d
  return null
}

/** Link que abre o WhatsApp com a mensagem pronta (na conversa do número, se houver). */
export function linkWhatsApp(telefone: string | null | undefined, texto: string): string {
  const n = numeroWhatsApp(telefone)
  const t = encodeURIComponent(texto)
  return n ? `https://wa.me/${n}?text=${t}` : `https://wa.me/?text=${t}`
}

export async function enviarReciboWhatsApp(
  imagem: Blob,
  nomeArquivo: string,
  opcoes: { telefone?: string | null; texto: string },
): Promise<'compartilhado' | 'cancelado' | 'baixado'> {
  const arquivo = new File([imagem], nomeArquivo, { type: imagem.type || 'image/jpeg' })
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean }
  if (typeof nav.share === 'function' && nav.canShare?.({ files: [arquivo] })) {
    try {
      await nav.share({ files: [arquivo], text: opcoes.texto })
      return 'compartilhado'
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'cancelado'
      // Outro erro: cai para o caminho do computador.
    }
  }
  const url = URL.createObjectURL(imagem)
  const a = document.createElement('a')
  a.href = url
  a.download = nomeArquivo
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
  window.open(linkWhatsApp(opcoes.telefone, opcoes.texto), '_blank')
  return 'baixado'
}
