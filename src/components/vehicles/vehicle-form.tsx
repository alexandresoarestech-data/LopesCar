"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createDemoVehicleAction, createVehicleAction } from "@/features/vehicles/actions";

export function VehicleForm({ onDone }: { onDone?: () => void } = {}) {
  const [pending, startTransition] = useTransition();
  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await createVehicleAction(formData);
      if (result.ok) { toast.success(result.message); onDone?.(); }
      else toast.error(result.error);
    });
  }
  function demo() {
    startTransition(async () => {
      const result = await createDemoVehicleAction();
      if (result.ok) { toast.success(result.message); onDone?.(); }
      else toast.error(result.error);
    });
  }
  return (
    <div className="space-y-4">
      <form action={submit} className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm sm:col-span-2"><span>Apelido</span><Input name="nickname" placeholder="Meu carro" required /></label>
        <label className="space-y-1 text-sm"><span>Marca</span><Input name="brand" placeholder="Volkswagen" required /></label>
        <label className="space-y-1 text-sm"><span>Modelo</span><Input name="model" placeholder="T-Cross" required /></label>
        <label className="space-y-1 text-sm"><span>Versão</span><Input name="version" /></label>
        <label className="space-y-1 text-sm"><span>Placa</span><Input name="plate" placeholder="ABC1D23" /></label>
        <label className="space-y-1 text-sm"><span>Ano fabricação</span><Input name="manufactureYear" type="number" /></label>
        <label className="space-y-1 text-sm"><span>Ano modelo</span><Input name="modelYear" type="number" /></label>
        <label className="space-y-1 text-sm"><span>Motor</span><Input name="engine" placeholder="Opcional" /></label>
        <label className="space-y-1 text-sm"><span>Combustível</span>
          <select name="fuelType" className="h-8 w-full rounded-lg border border-input bg-input/30 px-2.5 text-sm">
            <option value="">Não informado</option><option value="gasoline">Gasolina</option><option value="ethanol">Etanol</option><option value="flex">Flex</option><option value="diesel">Diesel</option><option value="electric">Elétrico</option><option value="hybrid">Híbrido</option>
          </select>
        </label>
        <Button type="submit" className="sm:col-span-2" disabled={pending}>Cadastrar veículo</Button>
      </form>
      <div className="border-t border-border pt-4">
        <Button type="button" variant="outline" className="w-full" onClick={demo} disabled={pending}>Criar veículo de demonstração</Button>
      </div>
    </div>
  );
}
