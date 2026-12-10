"use server";

import { z } from "zod";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/config/env";
import { mapDbError, zodFieldErrors, type ActionResult } from "@/lib/errors";

const loginSchema = z.object({
  email: z.email("E-mail inválido"),
  password: z.string().min(6, "Informe sua senha"),
});

const signupSchema = loginSchema.extend({
  displayName: z.string().trim().min(2, "Informe seu nome"),
});

export async function loginAction(formData: FormData): Promise<ActionResult> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, error: "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) return { ok: false, error: mapDbError(error) };
  redirect("/dashboard");
}

export async function signupAction(formData: FormData): Promise<ActionResult> {
  const parsed = signupSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    displayName: formData.get("displayName"),
  });
  if (!parsed.success) return { ok: false, error: "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { display_name: parsed.data.displayName },
      emailRedirectTo: `${publicEnv.appUrl}/auth/callback`,
    },
  });
  if (error) return { ok: false, error: mapDbError(error) };
  return { ok: true, message: "Conta criada. Confirme o e-mail antes de entrar." };
}

export async function recoverPasswordAction(formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ email: z.email("E-mail inválido") }).safeParse({ email: formData.get("email") });
  if (!parsed.success) return { ok: false, error: "Informe um e-mail válido." };
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.appUrl}/auth/callback?next=/auth/redefinir-senha`,
  });
  if (error) return { ok: false, error: mapDbError(error) };
  return { ok: true, message: "Se o e-mail existir, enviaremos um link de recuperação." };
}

export async function resetPasswordAction(formData: FormData): Promise<ActionResult> {
  const parsed = z.object({ password: z.string().min(6, "Use pelo menos 6 caracteres") }).safeParse({
    password: formData.get("password"),
  });
  if (!parsed.success) return { ok: false, error: "Use pelo menos 6 caracteres." };
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return { ok: false, error: mapDbError(error) };
  redirect("/dashboard");
}

export async function googleLoginAction(): Promise<ActionResult | never> {
  if (!publicEnv.googleAuthEnabled) return { ok: false, error: "Login com Google desativado." };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${publicEnv.appUrl}/auth/callback?next=/dashboard` },
  });
  if (error) return { ok: false, error: mapDbError(error) };
  redirect(data.url);
}

export async function logoutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
