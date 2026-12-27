import { prisma } from '@/lib/prisma'
import RocasClient from './rocas-client'
import { getSession } from '@/lib/session'
import { abasRocasPermitidas, normalizarPermissoes } from '@/lib/permissoes'

const SEM_VALORES_PRODUTOR = {
  valorBruto: null, valorPago: null, combustivel: 0, bandejaEmbalagem: 0,
  valesDinheiro: 0, creditos: 0, debitosAnteriores: 0,
}
const SEM_VALORES_MEEIRO = {
  valorBruto: 0, combustivel: 0, bandejaEmbalagem: 0, valesDinheiro: 0, creditos: 0,
  debitosAnteriores: 0, valesDeduzidos: 0, valorPago: 0, observacao: null,
}

export default async function RocasPage() {
  const session = await getSession()
  const abasPermitidas = abasRocasPermitidas(session?.role, normalizarPermissoes(session?.permissoes))
  // Só manda ao navegador os dados das abas que o usuário pode ver. Quem só
  // lança (ex.: atendente) recebe os fechamentos sem valores — as datas e o
  // status continuam, porque o lançamento avisa quando o dia já foi fechado.
  const temAba = (...ids: string[]) => ids.some(id => abasPermitidas.includes(id))
  const verFinanceiro = temAba('dashboard', 'pagamento', 'pagamento-produtor')
  const verCustos = verFinanceiro || temAba('lancamentos', 'notas')

  const [rocas, produtores, colheitas, parceiros, produtos, pagamentosMeeiro, rawFechamentos, rawCustos, rawVales, rawFechamentosMeeiro] = await Promise.all([
    prisma.controleRoca.findMany({
      include: {
        produtor: true,
        registros: { orderBy: { data: 'desc' } },
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.produtor.findMany({
      orderBy: { nome: 'asc' },
      include: { parceiros: true },
    }),
    prisma.colheitaDiaria.findMany({
      include: {
        produto: { select: { nome: true, unidade: true } },
        produtor: { select: { nome: true } },
        roca: { select: { nome: true, codigo: true } },
        parceiro: { select: { nome: true, codigo: true } },
      },
      orderBy: { data: 'desc' },
    }),
    prisma.parceiro.findMany({
      include: { produtor: { select: { id: true, nome: true, codigo: true } } },
      orderBy: { nome: 'asc' },
    }),
    prisma.produto.findMany({
      where: { ativo: true },
      orderBy: { nome: 'asc' },
      select: {
        id: true,
        nome: true,
        sku: true,
        unidade: true,
        preco: true,
        precoVenda: true,
        estoqueMinimo: true,
        estoqueMaximo: true,
      },
    }),
    prisma.pagamentoMeeiro.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.fechamentoPagamento.findMany({
      include: { produtor: true },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.lancamentoCusto.findMany({ orderBy: { data: 'desc' } }),
    prisma.vale.findMany({ orderBy: { data: 'desc' } }),
    prisma.fechamentoMeeiro.findMany({ orderBy: { createdAt: 'desc' } }),
  ])

  return (
    <RocasClient
      abasPermitidas={abasPermitidas}
      usuarioId={session?.userId}
      usuarioNome={session?.name}
      rocas={rocas.map(r => ({
        id:             r.id,
        codigo:         r.codigo,
        nome:           r.nome,
        area:           r.area,
        localizacao:    r.localizacao,
        mudasPlantadas: r.mudasPlantadas,
        cultura:        r.cultura,
        status:         r.status,
        dataPlantio:    r.dataPlantio?.toISOString() ?? null,
        dataColheita:   r.dataColheita?.toISOString() ?? null,
        observacao:     r.observacao,
        createdAt:      r.createdAt.toISOString(),
        produtor:       r.produtor ? { id: r.produtor.id, nome: r.produtor.nome, codigo: r.produtor.codigo } : null,
        registros:      r.registros.map(reg => ({
          id:        reg.id,
          data:      reg.data.toISOString(),
          tipo:      reg.tipo,
          descricao: reg.descricao,
          custo:     Number(reg.custo),
        })),
      }))}
      produtores={produtores.map(p => ({
        id:                p.id,
        codigo:            p.codigo,
        nome:              p.nome,
        tipo:              p.tipo,
        cpf:               p.cpf,
        cnpj:              p.cnpj,
        inscricaoEstadual: p.inscricaoEstadual,
        telefone:          p.telefone,
        endereco:          p.endereco,
        parceiros:         p.parceiros.map(par => ({
          id:          par.id,
          codigo:      par.codigo,
          nome:        par.nome,
          nomeFantasia:par.nomeFantasia,
          cpf:         par.cpf,
          chavePix:    par.chavePix,
          percentual:  par.percentual,
          valorEmba:   Number(par.valorEmba),
          endereco:    par.endereco,
          telefone:    par.telefone,
        })),
      }))}
      colheitas={colheitas.map(c => ({
        id:              c.id,
        data:            c.data.toISOString(),
        rocaId:          c.rocaId,
        rocaNome:        c.roca?.nome ?? null,
        rocaCodigo:      c.roca?.codigo ?? null,
        produtoId:       c.produtoId,
        produtoNome:     c.produto.nome,
        produtorId:      c.produtorId,
        produtorNome:    c.produtor?.nome ?? null,
        parceiroId:      c.parceiroId,
        parceiroNome:    c.parceiro?.nome ?? null,
        parceiroCodigo:  c.parceiro?.codigo ?? null,
        quantidadeTotal: c.quantidadeTotal,
        preco:           Number(c.preco),
        // Preço acertado no fechamento: só para quem vê a parte financeira.
        precoProdutor:   verFinanceiro && c.precoProdutor != null ? Number(c.precoProdutor) : null,
        precoMeeiro:     verFinanceiro && c.precoMeeiro != null ? Number(c.precoMeeiro) : null,
        percParceiro:    c.percParceiro,
        qualidade:       c.qualidade,
        nrDoc:           c.nrDoc,
        descarte:        c.descarte,
        bandeja:         Number(c.bandeja),
        responsavelId:   c.responsavelId,
        createdAt:       c.createdAt.toISOString(),
      }))}
      parceiros={parceiros.map(p => ({
        id:          p.id,
        codigo:      p.codigo,
        nome:        p.nome,
        nomeFantasia:p.nomeFantasia,
        cpf:         p.cpf,
        chavePix:    p.chavePix,
        percentual:  p.percentual,
        valorEmba:   Number(p.valorEmba),
        endereco:    p.endereco,
        telefone:    p.telefone,
        produtorId:  p.produtorId,
        produtorNome:p.produtor.nome,
        produtorCodigo: p.produtor.codigo,
      }))}
      produtos={produtos.map(p => ({
        id:           p.id,
        nome:         p.nome,
        sku:          p.sku,
        unidade:      p.unidade,
        preco:        Number(p.preco),
        precoVenda:   Number(p.precoVenda),
        estoqueMinimo:p.estoqueMinimo,
        estoqueMaximo:p.estoqueMaximo,
      }))}
      pagamentosMeeiro={(verFinanceiro ? pagamentosMeeiro : []).map(pg => ({
        id:         pg.id,
        parceiroId: pg.parceiroId,
        valor:      Number(pg.valor),
        formaPag:   pg.formaPag,
        conta:      pg.conta,
        dataPag:    pg.dataPag.toISOString(),
        observacao: pg.observacao,
        status:     pg.status,
        fechamentoMeeiroId: pg.fechamentoMeeiroId,
        createdAt:  pg.createdAt.toISOString(),
      }))}
      fechamentos={rawFechamentos.map(f => ({
        id:                 f.id,
        produtorId:         f.produtorId,
        produtorNome:       f.produtor.nome,
        dataInicio:         f.dataInicio.toISOString(),
        dataFim:            f.dataFim.toISOString(),
        dataPagamento:      f.dataPagamento.toISOString(),
        valorBruto:         f.valorBruto != null ? Number(f.valorBruto) : null,
        valorPago:          f.valorPago != null ? Number(f.valorPago) : null,
        combustivel:        Number(f.combustivel),
        bandejaEmbalagem:   Number(f.bandejaEmbalagem),
        valesDinheiro:      Number(f.valesDinheiro),
        creditos:           Number(f.creditos),
        debitosAnteriores:  Number(f.debitosAnteriores),
        status:             f.status,
        createdAt:          f.createdAt.toISOString(),
      })).map(f => verFinanceiro ? f : { ...f, ...SEM_VALORES_PRODUTOR })}
      custos={(verCustos ? rawCustos : []).map(c => ({
        id:                c.id,
        produtorId:        c.produtorId,
        rocaId:            c.rocaId,
        data:              c.data.toISOString(),
        combustivel:       Number(c.combustivel),
        bandejaEmbalagem:  Number(c.bandejaEmbalagem),
        valesDinheiro:     Number(c.valesDinheiro),
        creditos:          Number(c.creditos),
        debitosAnteriores: Number(c.debitosAnteriores),
        observacao:        c.observacao,
        createdAt:         c.createdAt.toISOString(),
      }))}
      vales={(verFinanceiro ? rawVales : []).map(v => ({
        id:                 v.id,
        produtorId:         v.produtorId,
        parceiroId:         v.parceiroId,
        valor:              Number(v.valor),
        data:               v.data.toISOString(),
        observacao:         v.observacao,
        status:             v.status,
        fechamentoId:       v.fechamentoId,
        fechamentoMeeiroId: v.fechamentoMeeiroId,
        createdAt:          v.createdAt.toISOString(),
      }))}
      fechamentosMeeiro={rawFechamentosMeeiro.map(f => ({
        id:             f.id,
        parceiroId:     f.parceiroId,
        dataInicio:     f.dataInicio.toISOString(),
        dataFim:        f.dataFim.toISOString(),
        dataPagamento:  f.dataPagamento.toISOString(),
        valorBruto:     Number(f.valorBruto),
        combustivel:    Number(f.combustivel),
        bandejaEmbalagem: Number(f.bandejaEmbalagem),
        valesDinheiro:  Number(f.valesDinheiro),
        creditos:       Number(f.creditos),
        debitosAnteriores: Number(f.debitosAnteriores),
        valesDeduzidos: Number(f.valesDeduzidos),
        valorPago:      Number(f.valorPago),
        status:         f.status,
        observacao:     f.observacao,
        createdAt:      f.createdAt.toISOString(),
      })).map(f => verFinanceiro ? f : { ...f, ...SEM_VALORES_MEEIRO })}
    />
  )
}
