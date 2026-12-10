import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppError } from "@/lib/errors";

export interface SessionUser {
  id: string;
  email: string | null;
}

/**
 * Data Access Layer: valida a sessão (JWT verificado via getClaims) uma vez por
 * requisição. Toda leitura/escrita privada passa por aqui e pelo RLS.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub, email: (data.claims.email as string | undefined) ?? null };
});

/** Para páginas: redireciona ao login. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

/** Para Server Actions e Route Handlers: lança erro 401. */
export async function authorize() {
  const user = await getSessionUser();
  if (!user) throw new AppError("Sessão expirada. Faça login novamente.", 401, "UNAUTHENTICATED");
  const supabase = await createClient();
  return { user, supabase };
}
