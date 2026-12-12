"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { registerMaintenanceAction } from "@/features/maintenance/actions";
import {
  COMMON_SERVICES,
  MAINTENANCE_KIND_OPTIONS,
  SERVICE_TYPE_OPTIONS,
} from "@/config/maintenance-services";
import type { ServiceType } from "@/types/db";

export interface PlanOption {
  id: string;
  name: string;
  serviceType: ServiceType;
}

const OTHER = "__other";
const selectClass = "h-8 w-full rounded-lg border border-input bg-input/30 px-2.5 text-sm";

function todayInSaoPaulo() {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
}

export function MaintenanceForm({ vehicleId, plans = [], currentKm }: {
  vehicleId: string;
  plans?: PlanOption[];
  currentKm?: number | null;
}) {
  const [pending, startTransition] = useTransition();
  const [service, setService] = useState("");
  const [customName, setCustomName] = useState("");
  const [serviceType, setServiceType] = useState<ServiceType>("replace");

  // Valor do select: "plan:<id>", "svc:<nome>" ou OTHER
  const plan = service.startsWith("plan:") ? plans.find((p) => `plan:${p.id}` === service) ?? null : null;
  const serviceName = plan ? plan.name : service.startsWith("svc:") ? service.slice(4) : service === OTHER ? customName.trim() : "";

  function chooseService(value: string) {
    setService(value);
    if (value.startsWith("plan:")) {
      const p = plans.find((item) => `plan:${item.id}` === value);
      if (p) setServiceType(p.serviceType);
    } else if (value.startsWith("svc:")) {
      const name = value.slice(4);
      const found = COMMON_SERVICES.flatMap((g) => g.items).find((i) => i.name === name);
      if (found) setServiceType(found.serviceType);
    }
  }

  return (
    <form action={(formData) => startTransition(async () => {
      if (!serviceName) {
        toast.error("Escolha o serviço feito.");
        return;
      }
      formData.set("vehicleId", vehicleId);
      formData.set("planName", serviceName);
      formData.set("planId", plan?.id ?? "");
      const result = await registerMaintenanceAction(formData);
      if (result.ok) {
        toast.success(result.message);
        setService("");
        setCustomName("");
      } else toast.error(result.error);
    })} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="vehicleId" value={vehicleId} />

      <label className="space-y-1 text-sm sm:col-span-2"><span>Serviço</span>
        <select value={service} onChange={(e) => chooseService(e.target.value)} className={selectClass} required>
          <option value="" disabled>Escolha o serviço</option>
          {plans.length > 0 && (
            <optgroup label="Plano do seu carro">
              {plans.map((p) => <option key={p.id} value={`plan:${p.id}`}>{p.name}</option>)}
            </optgroup>
          )}
          {COMMON_SERVICES.map((group) => (
            <optgroup key={group.group} label={group.group}>
              {group.items.map((item) => <option key={item.name} value={`svc:${item.name}`}>{item.name}</option>)}
            </optgroup>
          ))}
          <option value={OTHER}>Outro (escrever)</option>
        </select>
      </label>

      {service === OTHER && (
        <label className="space-y-1 text-sm sm:col-span-2"><span>Qual serviço?</span>
          <Input value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Ex.: Troca do coxim do motor" required />
        </label>
      )}

      <label className="space-y-1 text-sm"><span>Tipo</span>
        <select name="kind" defaultValue="preventive" className={selectClass}>
          {MAINTENANCE_KIND_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      <label className="space-y-1 text-sm"><span>O que foi feito</span>
        <select name="serviceType" value={serviceType} onChange={(e) => setServiceType(e.target.value as ServiceType)} className={selectClass}>
          {SERVICE_TYPE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>

      <label className="space-y-1 text-sm"><span>Data</span><Input name="serviceDate" type="date" defaultValue={todayInSaoPaulo()} required /></label>
      <label className="space-y-1 text-sm"><span>Quilometragem</span><Input name="km" type="number" min="0" defaultValue={currentKm ?? undefined} required /></label>
      <label className="space-y-1 text-sm sm:col-span-2"><span>Oficina</span><Input name="workshopName" placeholder="Opcional" /></label>
      <label className="space-y-1 text-sm"><span>Peças (R$)</span><Input name="partsCents" type="number" min="0" step="0.01" /></label>
      <label className="space-y-1 text-sm"><span>Mão de obra (R$)</span><Input name="laborCents" type="number" min="0" step="0.01" /></label>
      <Button type="submit" className="sm:col-span-2" disabled={pending}>Registrar atendimento</Button>
    </form>
  );
}
