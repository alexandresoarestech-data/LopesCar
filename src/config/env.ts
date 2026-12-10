/**
 * Variáveis de ambiente. Apenas NEXT_PUBLIC_* chegam ao navegador.
 * Serviços opcionais nunca são obrigatórios para o núcleo da aplicação.
 */

export const publicEnv = {
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  supabasePublishableKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "",
  googleAuthEnabled: process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true",
};

export function isSupabaseConfigured(): boolean {
  return Boolean(publicEnv.supabaseUrl && publicEnv.supabasePublishableKey);
}

/** Leitura de variáveis privadas — só deve ser chamada no servidor. */
export function serverEnv() {
  if (typeof window !== "undefined") throw new Error("serverEnv() chamado no navegador");
  return {
    supabaseSecretKey: process.env.SUPABASE_SECRET_KEY ?? "",
    googleMapsServerKey: process.env.GOOGLE_MAPS_SERVER_API_KEY ?? "",
    vehicleCatalogUrl: process.env.VEHICLE_CATALOG_API_URL || "https://fipe.parallelum.com.br/api/v2",
    vehicleCatalogKey: process.env.VEHICLE_CATALOG_API_KEY ?? "",
    anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
    anthropicModel: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
    resendApiKey: process.env.RESEND_API_KEY ?? "",
    emailFrom: process.env.EMAIL_FROM ?? "",
    cronSecret: process.env.CRON_SECRET ?? "",
  };
}

export function featureFlags() {
  const env = serverEnv();
  return {
    googlePlaces: Boolean(env.googleMapsServerKey),
    geocoding: Boolean(env.googleMapsServerKey),
    assistantAI: Boolean(env.anthropicApiKey),
    email: Boolean(env.resendApiKey && env.emailFrom),
    admin: Boolean(env.supabaseSecretKey),
  };
}
