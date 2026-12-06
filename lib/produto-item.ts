import 'server-only'
import { prisma } from '@/lib/prisma'

/**
 * Liga cada item de venda ao produto cadastrado (ItemPedido.produtoId).
 *
 * Antes o item guardava só o NOME do produto: renomear um morango separava as
 * vendas antigas no Resumo e no estoque. Agora o id vai gravado junto. O PDV
 * já manda o id; a tela de Pedidos manda só o nome, então o id é achado pelo
 * nome aqui (sem diferenciar maiúsculas). Item avulso, sem cadastro, fica sem id.
 */
export async function vincularProdutos<T extends { produto: string; produtoId?: string | null }>(
  itens: T[],
): Promise<(T & { produtoId: string | null })[]> {
  const idsInformados = [...new Set(itens.map(it => it.produtoId).filter((v): v is string => !!v))]
  const existentes = idsInformados.length
    ? new Set((await prisma.produto.findMany({ where: { id: { in: idsInformados } }, select: { id: true } })).map(p => p.id))
    : new Set<string>()

  const semId = [...new Set(
    itens.filter(it => !it.produtoId || !existentes.has(it.produtoId)).map(it => it.produto.trim()).filter(Boolean),
  )]
  const porNome = new Map<string, string>()
  if (semId.length) {
    const achados = await prisma.produto.findMany({
      where: { OR: semId.map(nome => ({ nome: { equals: nome, mode: 'insensitive' as const } })) },
      select: { id: true, nome: true, ativo: true },
      orderBy: [{ ativo: 'desc' }, { createdAt: 'asc' }],
    })
    for (const p of achados) {
      const k = p.nome.trim().toLowerCase()
      if (!porNome.has(k)) porNome.set(k, p.id)
    }
  }

  return itens.map(it => ({
    ...it,
    produtoId: it.produtoId && existentes.has(it.produtoId)
      ? it.produtoId
      : porNome.get(it.produto.trim().toLowerCase()) ?? null,
  }))
}
