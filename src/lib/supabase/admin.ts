import "server-only";
import { createClient } from "@supabase/supabase-js";
import { publicEnv, serverEnv } from "@/config/env";

/**
 * Cliente com a chave secreta (ignora RLS). Uso restrito a:
 *   - jobs agendados (cron) protegidos por CRON_SECRET;
 *   - exclusão de conta (após autenticação do próprio usuário);
 *   - escrita no cache do catálogo veicular.
 * Nunca exponha este cliente a dados vindos do usuário sem autorização prévia.
 */
export function createAdminClient() {
  const { supabaseSecretKey } = serverEnv();
  if (!supabaseSecretKey) return null;
  return createClient(publicEnv.supabaseUrl, supabaseSecretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
