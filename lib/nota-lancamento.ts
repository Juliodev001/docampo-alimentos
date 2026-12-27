// Número da nota de lançamento (campo nrDoc da colheita).
//
// Uma nota só pode ser lançada UMA vez no sistema inteiro: o bloco de notas é
// um só, então "150" do Carlos e "150" da Valdene seriam a mesma nota lançada
// duas vezes. Uma nota pode ter vários produtos e vários meeiros — essas
// colheitas saem juntas do mesmo lançamento e são todas da mesma nota.
//
// Para comparar, o número é normalizado: sem espaços, em maiúsculas e sem zeros
// à esquerda ("0150", " 150 " e "150" são a mesma nota).

export function normalizarNota(valor: unknown): string {
  if (typeof valor !== 'string' && typeof valor !== 'number') return ''
  return String(valor).replace(/\s+/g, '').toUpperCase().replace(/^0+(?=.)/, '')
}

export type NotaLancada = {
  nrDoc: string
  data: string // AAAA-MM-DD
  produtor: string | null
}

function dataBR(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

export function mensagemNotaRepetida(n: NotaLancada) {
  return `A nota ${n.nrDoc} já foi lançada em ${dataBR(n.data)}${n.produtor ? ` para ${n.produtor}` : ''}. A mesma nota não pode ser lançada duas vezes.`
}
