"use client";

import { useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthCard } from "./auth-card";
import { signupAction } from "@/features/auth/actions";

export function SignupForm() {
  const [pending, startTransition] = useTransition();
  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await signupAction(formData);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  }
  return (
    <AuthCard title="Criar conta" description="Comece a organizar seus veículos" footer={
      <>Já possui conta? <Link className="text-primary hover:underline" href="/login">Entrar</Link></>
    }>
      <form action={submit} className="space-y-3">
        <label className="block space-y-1 text-sm"><span>Nome</span><Input name="displayName" autoComplete="name" required /></label>
        <label className="block space-y-1 text-sm"><span>E-mail</span><Input name="email" type="email" autoComplete="email" required /></label>
        <label className="block space-y-1 text-sm"><span>Senha</span><Input name="password" type="password" autoComplete="new-password" required /></label>
        <Button type="submit" className="w-full" disabled={pending}>Criar conta</Button>
      </form>
    </AuthCard>
  );
}
