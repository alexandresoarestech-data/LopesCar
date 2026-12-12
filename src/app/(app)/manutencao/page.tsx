import { cookies } from "next/headers";
import Link from "next/link";
import { Navigation } from "lucide-react";
import { requireUser } from "@/features/auth/session";
import { getPrimaryVehicle, listVehicles } from "@/repositories/vehicles";
import { getVehicleDashboard } from "@/repositories/dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MaintenanceForm } from "@/components/maintenance/maintenance-form";
import { evaluatePlan, isPending, type EngineContext } from "@/features/maintenance/domain/engine";
import { PLAN_STATUS_LABEL } from "@/config/labels";

export default async function ManutencaoPage() {
  const user = await requireUser();
  const vehicles = await listVehicles(user.id);
  const primary = await getPrimaryVehicle(user.id);
  const cookieStore = await cookies();
  const cookieId = cookieStore.get("gc_vehicle")?.value;
  const vehicle = cookieId ? vehicles.find((item) => item.id === cookieId) ?? primary : primary;
  if (!vehicle) return <div><h1 className="text-2xl font-semibold">Manutenção</h1><p className="mt-2 text-sm text-muted-foreground">Cadastre um veículo primeiro.</p></div>;
  const data = await getVehicleDashboard(vehicle.id);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const ctx: EngineContext = { currentKm: vehicle.current_km, today, kmThresholds: [1000, 500, 100], dayThresholds: [30, 7], dailyAvgKm: null };
  const planOptions = data.plans
    .filter((plan) => plan.applicable)
    .map((plan) => {
      const { status } = evaluatePlan({ ruleType: plan.rule_type, criticality: plan.criticality, intervalKm: plan.interval_km, intervalMonths: plan.interval_months, lastServiceKm: plan.last_service_km, lastServiceDate: plan.last_service_date, historyKnown: plan.history_known, applicable: plan.applicable }, ctx);
      return { id: plan.id, name: plan.name, serviceType: plan.service_type, statusLabel: PLAN_STATUS_LABEL[status] ?? null, pending: isPending(status) };
    });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h1 className="text-2xl font-semibold">Manutenção</h1><p className="mt-1 text-sm text-muted-foreground">{vehicle.nickname}</p></div>
        <Link href="/navegar" className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 font-semibold text-primary-foreground transition-colors hover:bg-brand-dark">
          <Navigation className="size-5" /> Navegar
        </Link>
      </div>
      <Card><CardHeader><CardTitle>Registrar atendimento</CardTitle></CardHeader><CardContent><MaintenanceForm vehicleId={vehicle.id} currentKm={vehicle.current_km} plans={planOptions} /></CardContent></Card>
      <Card><CardHeader><CardTitle>Plano</CardTitle></CardHeader><CardContent className="space-y-2">
        {data.plans.map((plan) => {
          const evaluation = evaluatePlan({ ruleType: plan.rule_type, criticality: plan.criticality, intervalKm: plan.interval_km, intervalMonths: plan.interval_months, lastServiceKm: plan.last_service_km, lastServiceDate: plan.last_service_date, historyKnown: plan.history_known, applicable: plan.applicable }, ctx);
          return (
            <div key={plan.id} className="flex items-center justify-between border-b border-border py-3 last:border-0">
              <div><p className="font-medium">{plan.name}</p><p className="text-xs text-muted-foreground">{plan.interval_km ? `${plan.interval_km.toLocaleString("pt-BR")} km` : "Intervalo não confirmado"} · {plan.interval_months ? `${plan.interval_months} meses` : ""}</p></div>
              <span className={`text-xs ${evaluation.status === "critical" || evaluation.status === "overdue" ? "text-danger" : "text-muted-foreground"}`}>{evaluation.status === "needs_verification" || evaluation.status === "no_history" ? "Necessita verificação" : evaluation.status.replaceAll("_", " ")}</span>
            </div>
          );
        })}
        {!data.plans.length && <p className="text-sm text-muted-foreground">Nenhum item no plano. Use “Gerar plano” na Garagem.</p>}
      </CardContent></Card>
    </div>
  );
}
