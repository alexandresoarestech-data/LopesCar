"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registerFuelAction } from "@/features/fuel/actions";

export function FuelForm({ vehicleId }: { vehicleId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <form action={(formData) => startTransition(async () => {
      formData.set("vehicleId", vehicleId);
      const result = await registerFuelAction(formData);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    })} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="vehicleId" value={vehicleId} />
      <label className="space-y-1 text-sm"><span>Data e hora</span><Input name="fueledAt" type="datetime-local" required /></label>
      <label className="space-y-1 text-sm"><span>Quilometragem</span><Input name="km" type="number" min="0" required /></label>
      <label className="space-y-1 text-sm"><span>Litros</span><Input name="liters" type="number" min="0.001" step="0.001" required /></label>
      <label className="space-y-1 text-sm"><span>Preço por litro</span><Input name="pricePerLiter" placeholder="6,299" required /></label>
      <label className="space-y-1 text-sm sm:col-span-2"><span>Posto</span><Input name="stationName" /></label>
      <Button type="submit" className="sm:col-span-2" disabled={pending}>Registrar abastecimento</Button>
    </form>
  );
}
