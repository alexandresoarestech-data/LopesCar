"use client";

import { useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthCard } from "./auth-card";
import { recoverPasswordAction } from "@/features/auth/actions";

export function RecoverForm() {
  const [pending, startTransition] = useTransition();
  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await recoverPasswordAction(formData);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  }
  return (
    <div className="w-full max-w-sm">
      <AuthCard title="Recuperar senha" description="Enviaremos um link seguro" footer={
        <Link className="text-primary hover:underline" href="/login">Voltar ao login</Link>
      }>
        <form action={submit} className="space-y-3">
          <label className="block space-y-1 text-sm"><span>E-mail</span><Input name="email" type="email" required /></label>
          <Button type="submit" className="w-full" disabled={pending}>Enviar link</Button>
        </form>
      </AuthCard>
    </div>
  );
}
