"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { generatePlanAction } from "@/features/vehicles/actions";

export function GeneratePlanButton({ vehicleId }: { vehicleId: string }) {
  const [pending, startTransition] = useTransition();
  return (
    <Button variant="outline" size="sm" disabled={pending} onClick={() => startTransition(async () => {
      const result = await generatePlanAction(vehicleId);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    })}>Gerar plano</Button>
  );
}
