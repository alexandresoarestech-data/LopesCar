"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuthCard } from "./auth-card";
import { resetPasswordAction } from "@/features/auth/actions";

export function ResetPasswordForm() {
  const [pending, startTransition] = useTransition();
  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await resetPasswordAction(formData);
      if (!result.ok) toast.error(result.error);
    });
  }
  return (
    <div className="w-full max-w-sm">
      <AuthCard title="Nova senha" description="Defina uma senha de acesso">
        <form action={submit} className="space-y-3">
          <label className="block space-y-1 text-sm"><span>Nova senha</span><Input name="password" type="password" autoComplete="new-password" required /></label>
          <Button type="submit" className="w-full" disabled={pending}>Salvar senha</Button>
        </form>
      </AuthCard>
    </div>
  );
}
