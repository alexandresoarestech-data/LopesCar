"use client";

import { createBrowserClient } from "@supabase/ssr";
import { publicEnv } from "@/config/env";

let client: ReturnType<typeof createBrowserClient> | null = null;

/** Cliente do navegador — usa apenas a chave publicável; RLS protege os dados. */
export function getBrowserSupabase() {
  client ??= createBrowserClient(publicEnv.supabaseUrl, publicEnv.supabasePublishableKey);
  return client;
}
