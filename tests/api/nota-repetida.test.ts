import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('@/lib/prisma', () => ({
  prisma: {
    $queryRaw: vi.fn(),
    colheitaDiaria: { findUnique: vi.fn(), update: vi.fn() },
  },
}))
vi.mock('server-only', () => ({}))
vi.mock('next/cache', () => ({ revalidateTag: vi.fn() }))
vi.mock('@/lib/mem-cache', () => ({ memCache: { fetch: vi.fn(), invalidate: vi.fn() } }))
vi.mock('@/lib/session', () => ({ getSession: vi.fn() }))
vi.mock('@/lib/estoque-colheita', () => ({
  sincronizarEstoqueDaColheita: vi.fn(),
  removerEstoqueDaColheita: vi.fn(),
}))
vi.mock('@/lib/colheita-criar', () => ({
  colheitaValida: (c: { produtoId?: string; quantidadeTotal?: number }) => !!c.produtoId && !!c.quantidadeTotal,
  criarColheita: vi.fn(async (c: object) => ({ id: 'nova', ...c })),
  desfazerColheita: vi.fn(),
}))

import { NextRequest } from 'next/server'
import { prisma } from '@/lib/prisma'
import { getSession } from '@/lib/session'
import { criarColheita, desfazerColheita } from '@/lib/colheita-criar'
import { normalizarNota } from '@/lib/nota-lancamento'
import { POST } from '@/app/api/colheita/route'
import { POST as POST_LOTE } from '@/app/api/colheita/lote/route'
import { PUT } from '@/app/api/colheita/[id]/route'

const req = (body: unknown, metodo = 'POST') =>
  new NextRequest('http://localhost/api/colheita', { method: metodo, body: JSON.stringify(body) })
const item = (extra: object = {}) => ({ data: '2026-12-10', produtoId: 'p1', produtorId: 'carlos', quantidadeTotal: 5, ...extra })
const jaLancada = { id: 'c1', data: new Date('2026-12-10'), produtorId: 'carlos', nrDoc: '150', produtor: 'Carlos' }

beforeEach(() => {
  vi.clearAllMocks()
  vi.mocked(getSession).mockResolvedValue({ userId: 'u1' } as never)
  vi.mocked(prisma.$queryRaw).mockResolvedValue([])
})

describe('normalizarNota', () => {
  it('ignora espaços, maiúsculas e zeros à esquerda', () => {
    expect(normalizarNota(' 0150 ')).toBe('150')
    expect(normalizarNota('a 12')).toBe('A12')
    expect(normalizarNota('0')).toBe('0')
    expect(normalizarNota(null)).toBe('')
  })
})

describe('trava da nota repetida', () => {
  it('recusa a nota já lançada, sem gravar nada', async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([jaLancada])
    const res = await POST(req(item({ nrDoc: '150' })))
    expect(res.status).toBe(409)
    expect((await res.json()).error).toContain('A nota 150 já foi lançada em 10/12/2026 para Carlos')
    expect(criarColheita).not.toHaveBeenCalled()
  })

  it('aceita lançamento sem nota sem consultar o banco', async () => {
    expect((await POST(req(item()))).status).toBe(201)
    expect(prisma.$queryRaw).not.toHaveBeenCalled()
  })

  it('no lote, a mesma nota vale para vários produtos', async () => {
    const res = await POST_LOTE(req({ colheitas: [item({ nrDoc: '151' }), item({ nrDoc: '151', produtoId: 'p2' })] }))
    expect(res.status).toBe(201)
    expect(criarColheita).toHaveBeenCalledTimes(2)
  })

  it('no lote, uma nota repetida barra o lançamento inteiro', async () => {
    vi.mocked(prisma.$queryRaw).mockResolvedValue([jaLancada])
    const res = await POST_LOTE(req({ colheitas: [item({ nrDoc: '999' }), item({ nrDoc: '150' })] }))
    expect(res.status).toBe(409)
    expect(criarColheita).not.toHaveBeenCalled()
  })

  it('no lote, erro no meio desfaz o que já tinha gravado', async () => {
    vi.mocked(criarColheita).mockResolvedValueOnce({ id: 'x1' } as never).mockRejectedValueOnce(new Error('caiu'))
    const res = await POST_LOTE(req({ colheitas: [item({ nrDoc: '152' }), item({ nrDoc: '152' })] }))
    expect(res.status).toBe(500)
    expect(desfazerColheita).toHaveBeenCalledTimes(1)
    expect(desfazerColheita).toHaveBeenCalledWith('x1')
  })
})

describe('trava ao editar', () => {
  const editar = (body: object) => PUT(req(body, 'PUT'), { params: Promise.resolve({ id: 'c9' }) })
  beforeEach(() => {
    vi.mocked(prisma.colheitaDiaria.update).mockResolvedValue({ id: 'c9', preco: 1 } as never)
    vi.mocked(prisma.$queryRaw).mockResolvedValue([jaLancada])
  })

  it('recusa trocar para a nota de outro produtor', async () => {
    vi.mocked(prisma.colheitaDiaria.findUnique).mockResolvedValue({ nrDoc: '7', produtorId: 'valdene', data: new Date('2026-12-10') } as never)
    expect((await editar({ nrDoc: '150' })).status).toBe(409)
    expect(prisma.colheitaDiaria.update).not.toHaveBeenCalled()
  })

  it('deixa editar sem mudar a nota', async () => {
    vi.mocked(prisma.colheitaDiaria.findUnique).mockResolvedValue({ nrDoc: '0150', produtorId: 'valdene', data: new Date('2026-12-10') } as never)
    expect((await editar({ nrDoc: '150', preco: 9 })).status).toBe(200)
  })

  it('aceita juntar na nota do mesmo produtor e mesmo dia', async () => {
    vi.mocked(prisma.colheitaDiaria.findUnique).mockResolvedValue({ nrDoc: null, produtorId: 'carlos', data: new Date('2026-12-10') } as never)
    expect((await editar({ nrDoc: '150' })).status).toBe(200)
  })
})
