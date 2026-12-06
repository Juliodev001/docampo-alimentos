-- Item de venda ligado ao produto cadastrado (antes só o nome era gravado).
ALTER TABLE "ItemPedido" ADD COLUMN IF NOT EXISTS "produtoId" TEXT;
CREATE INDEX IF NOT EXISTS "ItemPedido_produtoId_idx" ON "ItemPedido"("produtoId");

-- Vendas antigas: liga pelo nome, como o sistema fazia até aqui.
UPDATE "ItemPedido" i
SET "produtoId" = (
  SELECT p.id FROM "Produto" p
  WHERE lower(btrim(p.nome)) = lower(btrim(i.produto))
  ORDER BY p.ativo DESC, p."createdAt" ASC
  LIMIT 1
)
WHERE i."produtoId" IS NULL;
