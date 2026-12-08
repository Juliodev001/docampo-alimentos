-- ============================================================================
--  RESET DO MOVIMENTO — banco "horti" (Do Campo Alimentos)
--
--  >>> FAÇA O BACKUP ANTES (pg_dump). Isto apaga dados e não tem desfazer. <<<
--
--  MANTÉM (cadastros e acesso):
--    Usuários e permissões (User) · Configurações (Configuracao)
--    Produtores (Produtor) · Meeiros (Parceiro) · Roças (ControleRoca)
--    Produtos (Produto) · Clientes (+ endereços e contatos)
--    Fornecedores (+ endereços e contatos) · Transportadoras
--    Centros de custo e tipos de custo · Contas bancárias (saldo inicial)
--
--  APAGA (todo o movimento):
--    Lançamentos de colheita e seus custos · Fechamentos de produtor e meeiro
--    Vales e pagamentos de meeiro · Pedidos, PDV e itens · Estoque (entradas e
--    saídas) · Compras · Contas a receber (títulos) · Movimentações do caixa
--    Notas fiscais · Devoluções · Romaneios · Produção · Saídas da lavoura
--    Histórico das roças (RegistroRoca) · Documentos lidos (Leitor)
--
--  Nenhum cadastro mantido aponta para estas tabelas, por isso não há
--  CASCADE: se alguma ligação inesperada existir, o comando falha e NADA é
--  apagado (tudo roda numa transação). A numeração de pedidos volta para 1.
--
--  Rodar no VPS:
--    sudo -u postgres psql -d horti -v ON_ERROR_STOP=1 < prisma/sql/reset-movimento.sql
-- ============================================================================

BEGIN;

TRUNCATE TABLE
  "DocumentoDigitalizado",
  "LancamentoCusto",
  "Movimentacao",
  "ItemPedido",
  "Pedido",
  "ItemDevolucao",
  "Devolucao",
  "ItemNF",
  "NotaFiscal",
  "TituloFinanceiro",
  "ItemRomaneio",
  "Romaneio",
  "PagamentoMeeiro",
  "Vale",
  "FechamentoMeeiro",
  "FechamentoPagamento",
  "SaidaProducao",
  "EntradaProducao",
  "RegistroProducao",
  "ItemCompra",
  "Compra",
  "EntradaEstoque",
  "SaidaLavoura",
  "ColheitaDiaria",
  "RegistroRoca"
RESTART IDENTITY;

COMMIT;

-- Conferência: cadastros com a contagem de antes, movimento zerado.
SELECT 'Usuarios' AS tabela, count(*) FROM "User"
UNION ALL SELECT 'Produtores', count(*) FROM "Produtor"
UNION ALL SELECT 'Meeiros', count(*) FROM "Parceiro"
UNION ALL SELECT 'Rocas', count(*) FROM "ControleRoca"
UNION ALL SELECT 'Produtos', count(*) FROM "Produto"
UNION ALL SELECT 'Clientes', count(*) FROM "Cliente"
UNION ALL SELECT 'Fornecedores', count(*) FROM "Fornecedor"
UNION ALL SELECT 'Lancamentos (0)', count(*) FROM "ColheitaDiaria"
UNION ALL SELECT 'Fechamentos (0)', count(*) FROM "FechamentoPagamento"
UNION ALL SELECT 'Pedidos (0)', count(*) FROM "Pedido"
UNION ALL SELECT 'Estoque (0)', count(*) FROM "EntradaEstoque";
