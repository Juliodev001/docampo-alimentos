import { prisma } from '@/lib/prisma'
import { normalizarNota, type NotaLancada } from '@/lib/nota-lancamento'

type Linha = { id: string; data: Date; produtorId: string | null; nrDoc: string; produtor: string | null }

/**
 * Colheitas já gravadas com alguma destas notas (comparação normalizada, ver
 * lib/nota-lancamento). `ignorar` deixa de fora as linhas que são a própria
 * nota sendo editada.
 */
export async function buscarNotasLancadas(
  notas: unknown[],
  ignorar?: (l: { id: string; data: string; produtorId: string | null }) => boolean,
): Promise<NotaLancada[]> {
  const chaves = [...new Set(notas.map(normalizarNota).filter(Boolean))]
  if (chaves.length === 0) return []
  const linhas = await prisma.$queryRaw<Linha[]>`
    SELECT c.id, c.data, c."produtorId", c."nrDoc", p.nome AS produtor
    FROM "ColheitaDiaria" c
    LEFT JOIN "Produtor" p ON p.id = c."produtorId"
    WHERE c."nrDoc" IS NOT NULL
      AND regexp_replace(upper(regexp_replace(c."nrDoc", '\\s', '', 'g')), '^0+(?=.)', '') = ANY(${chaves})
    ORDER BY c.data DESC
    LIMIT 100`
  return linhas
    .map((l) => ({ ...l, data: new Date(l.data).toISOString().slice(0, 10) }))
    .filter((l) => !ignorar?.(l))
    .map((l) => ({ nrDoc: l.nrDoc, data: l.data, produtor: l.produtor }))
}
