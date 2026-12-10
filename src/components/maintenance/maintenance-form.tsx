"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registerMaintenanceAction } from "@/features/maintenance/actions";

export function MaintenanceForm({ vehicleId }: { vehicleId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <form action={(formData) => startTransition(async () => {
      formData.set("vehicleId", vehicleId);
      const result = await registerMaintenanceAction(formData);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    })} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <label className="space-y-1 text-sm"><span>Serviço</span><Input name="planName" placeholder="Ex.: Troca de óleo" required /></label>
      <label className="space-y-1 text-sm"><span>Data</span><Input name="serviceDate" type="date" required /></label>
      <label className="space-y-1 text-sm"><span>Quilometragem</span><Input name="km" type="number" min="0" required /></label>
      <label className="space-y-1 text-sm"><span>Oficina</span><Input name="workshopName" /></label>
      <label className="space-y-1 text-sm"><span>Peças (R$)</span><Input name="partsCents" type="number" min="0" step="0.01" /></label>
      <label className="space-y-1 text-sm"><span>Mão de obra (R$)</span><Input name="laborCents" type="number" min="0" step="0.01" /></label>
      <Button type="submit" className="sm:col-span-2" disabled={pending}>Registrar atendimento</Button>
    </form>
  );
}
