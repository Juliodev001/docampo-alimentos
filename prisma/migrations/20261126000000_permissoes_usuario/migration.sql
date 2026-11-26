-- Permissões por usuário: null = acesso total (comportamento antigo).
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "permissoes" JSONB;
