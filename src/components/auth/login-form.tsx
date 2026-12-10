"use client";

import { useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthCard } from "./auth-card";
import { googleLoginAction, loginAction } from "@/features/auth/actions";
import { publicEnv } from "@/config/env";

export function LoginForm() {
  const [pending, startTransition] = useTransition();

  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await loginAction(formData);
      if (!result.ok) toast.error(result.error);
    });
  }

  function google() {
    startTransition(async () => {
      const result = await googleLoginAction();
      if (!result.ok) toast.error(result.error);
    });
  }

  return (
    <AuthCard title="Entrar" description="Acesse sua garagem" footer={
      <>Novo por aqui? <Link className="text-primary hover:underline" href="/cadastro">Criar conta</Link></>
    }>
      {publicEnv.googleAuthEnabled && (
        <Button type="button" variant="outline" className="w-full" onClick={google} disabled={pending}>
          Continuar com Google
        </Button>
      )}
      <form action={submit} className="space-y-3">
        <label className="block space-y-1 text-sm">
          <span>E-mail</span>
          <Input name="email" type="email" autoComplete="email" required />
        </label>
        <label className="block space-y-1 text-sm">
          <span>Senha</span>
          <Input name="password" type="password" autoComplete="current-password" required />
        </label>
        <Button type="submit" className="w-full" disabled={pending}>Entrar</Button>
      </form>
      <div className="text-center">
        <Link className="text-sm text-muted-foreground hover:text-foreground" href="/recuperar-senha">Esqueci minha senha</Link>
      </div>
    </AuthCard>
  );
}
