-- Preço da caixa acertado no fechamento, separado para produtor e meeiro.
-- Vazio (NULL) = vale o preço do lançamento, como sempre foi. Nada que já existe muda.
ALTER TABLE "ColheitaDiaria" ADD COLUMN IF NOT EXISTS "precoProdutor" DECIMAL(12,4);
ALTER TABLE "ColheitaDiaria" ADD COLUMN IF NOT EXISTS "precoMeeiro" DECIMAL(12,4);
