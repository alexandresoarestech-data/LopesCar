"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ingestOdometerAction } from "@/features/odometer/actions";

export function OdometerForm({ vehicleId }: { vehicleId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <form action={(formData) => startTransition(async () => {
      formData.set("vehicleId", vehicleId);
      const result = await ingestOdometerAction(formData);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    })} className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <label className="space-y-1 text-sm"><span>Quilometragem</span><Input name="km" type="number" min="0" required /></label>
      <label className="space-y-1 text-sm"><span>Data e hora</span><Input name="recordedAt" type="datetime-local" /></label>
      <Button type="submit" className="self-end" disabled={pending}>Registrar</Button>
    </form>
  );
}
