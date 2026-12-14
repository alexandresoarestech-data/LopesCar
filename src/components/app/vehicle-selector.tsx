"use client";

import { useTransition } from "react";
import { Car } from "lucide-react";
import { toast } from "sonner";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { setActiveVehicleAction } from "@/features/vehicles/actions";
import type { VehicleRow } from "@/types/db";

export function VehicleSelector({ vehicles, activeId }: { vehicles: VehicleRow[]; activeId: string | null }) {
  const [pending, startTransition] = useTransition();
  if (!vehicles.length) return <div className="flex h-8 items-center gap-2 text-sm text-muted-foreground"><Car className="size-4" />Nenhum veículo</div>;
  return (
    <Select
      items={vehicles.map((vehicle) => ({ value: vehicle.id, label: vehicle.nickname }))}
      value={activeId ?? vehicles[0].id}
      disabled={pending}
      onValueChange={(value) => {
        if (typeof value !== "string") return;
        startTransition(async () => {
          const result = await setActiveVehicleAction(value);
          if (!result.ok) toast.error(result.error);
        });
      }}
    >
      <SelectTrigger className="w-full max-w-56">
        <Car className="size-4 text-primary" />
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {vehicles.map((vehicle) => (
          <SelectItem key={vehicle.id} value={vehicle.id}>
            {vehicle.nickname}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
