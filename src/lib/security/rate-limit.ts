import "server-only";
import type { ServerSupabase } from "@/lib/supabase/server";
import { AppError } from "@/lib/errors";

/** Limites por usuário (janela fixa, contabilizada no banco — funciona em serverless). */
export const RATE_LIMITS = {
  cep: { limit: 30, windowSeconds: 60 },
  geocode: { limit: 20, windowSeconds: 60 },
  places: { limit: 15, windowSeconds: 60 },
  placeDetails: { limit: 30, windowSeconds: 60 },
  catalog: { limit: 60, windowSeconds: 60 },
  assistant: { limit: 10, windowSeconds: 60 },
  assistantDaily: { limit: 100, windowSeconds: 86_400 },
  export: { limit: 5, windowSeconds: 3600 },
} as const;

export type RateLimitBucket = keyof typeof RATE_LIMITS;

export async function enforceRateLimit(supabase: ServerSupabase, bucket: RateLimitBucket) {
  const { limit, windowSeconds } = RATE_LIMITS[bucket];
  const { data, error } = await supabase.rpc("consume_rate_limit", {
    p_bucket: bucket,
    p_limit: limit,
    p_window_seconds: windowSeconds,
  });
  if (error) throw new AppError("Não foi possível validar o limite de uso.", 503, "RATE_LIMIT_UNAVAILABLE");
  if (data !== true) throw new AppError("Muitas requisições. Aguarde alguns instantes.", 429, "RATE_LIMITED");
}
