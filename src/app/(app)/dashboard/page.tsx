import { cookies } from "next/headers";
import { requireUser } from "@/features/auth/session";
import { getPrimaryVehicle, listVehicles } from "@/repositories/vehicles";
import { getVehicleDashboard } from "@/repositories/dashboard";
import { evaluatePlan, type EngineContext } from "@/features/maintenance/domain/engine";
import { computeMaintenanceScore, scoreLabel } from "@/features/maintenance/domain/score";
import { computeUsageStats } from "@/features/odometer/domain/odometer";
import { formatCents } from "@/lib/utils/money";
import { formatKm } from "@/lib/utils/format";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Gauge, Wallet, Wrench, Fuel } from "lucide-react";

export default async function DashboardPage() {
  const user = await requireUser();
  const vehicles = await listVehicles(user.id);
  const primary = await getPrimaryVehicle(user.id);
  const cookieStore = await cookies();
  const cookieId = cookieStore.get("gc_vehicle")?.value;
  const vehicle = cookieId ? vehicles.find((item) => item.id === cookieId) ?? primary : primary;

  if (!vehicle) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <Card><CardContent className="py-8 text-center text-muted-foreground">Cadastre seu primeiro veículo ou crie o veículo de demonstração na Garagem.</CardContent></Card>
      </div>
    );
  }

  const data = await getVehicleDashboard(vehicle.id);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const readings = data.odometer.map((row) => ({ km: row.effective_km, recordedAt: row.recorded_at }));
  const usage = computeUsageStats(readings, vehicle.current_km, today);
  const ctx: EngineContext = {
    currentKm: vehicle.current_km,
    today,
    kmThresholds: [1000, 500, 100],
    dayThresholds: [30, 7],
    dailyAvgKm: usage.dailyAvgKm,
  };
  const planEvaluations = data.plans.map((plan) => ({
    status: evaluatePlan({
      ruleType: plan.rule_type,
      criticality: plan.criticality,
      intervalKm: plan.interval_km,
      intervalMonths: plan.interval_months,
      lastServiceKm: plan.last_service_km,
      lastServiceDate: plan.last_service_date,
      historyKnown: plan.history_known,
      applicable: plan.applicable,
    }, ctx).status,
    criticality: plan.criticality,
  }));
  const odometerUpdateDays = vehicle.last_odometer_at
    ? Math.floor((Date.parse(`${today}T12:00:00-03:00`) - Date.parse(vehicle.last_odometer_at)) / 86400000)
    : null;
  const score = computeMaintenanceScore(planEvaluations, odometerUpdateDays);
  const pendingPlans = planEvaluations.filter((item) => item.status === "critical" || item.status === "overdue" || item.status === "due_soon").length;
  const monthExpense = data.expenses
    .filter((expense) => expense.expense_date.startsWith(today.slice(0, 7)))
    .reduce((sum, expense) => sum + expense.amount_cents, 0);
  const metrics = [
    [Gauge, "Quilometragem", formatKm(vehicle.current_km), "Registro atual"],
    [Wrench, "Manutenção", String(pendingPlans), "pendências"],
    [Fuel, "Consumo médio", usage.insufficient ? "Dados insuficientes" : `${usage.monthlyAvgKm?.toFixed(0) ?? "—"} km/mês`, "Estimativa"],
    [Wallet, "Despesas no mês", formatCents(monthExpense), "somente real"],
  ] as const;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="mt-1 text-sm text-muted-foreground">{vehicle.brand} {vehicle.model} {vehicle.version ?? ""}</p>
      </div>
      {vehicle.is_demo && <div className="rounded-lg border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">Demonstração: histórico e abastecimentos são ilustrativos.</div>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {metrics.map(([Icon, label, value, detail]) => (
          <Card key={label}>
            <CardHeader className="pb-2"><CardDescription>{label}</CardDescription></CardHeader>
            <CardContent>
              <div className="flex items-end justify-between">
                <div><p className="gauge-num text-2xl font-semibold">{value}</p><p className="mt-1 text-xs text-muted-foreground">{detail}</p></div>
                <Icon className="size-5 text-primary" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-[1fr_1.5fr]">
        <Card>
          <CardHeader><CardTitle>Maintenance Score</CardTitle><CardDescription>Organização do plano, não diagnóstico mecânico</CardDescription></CardHeader>
          <CardContent>
            <p className="gauge-num text-5xl font-semibold">{score.score ?? "—"}</p>
            <p className="mt-2 text-sm text-muted-foreground">{score.score === null ? score.insufficientReason : scoreLabel(score.score)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Próximos atendimentos</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {data.plans.slice(0, 6).map((plan) => {
              const evaluation = evaluatePlan({
                ruleType: plan.rule_type,
                criticality: plan.criticality,
                intervalKm: plan.interval_km,
                intervalMonths: plan.interval_months,
                lastServiceKm: plan.last_service_km,
                lastServiceDate: plan.last_service_date,
                historyKnown: plan.history_known,
                applicable: plan.applicable,
              }, ctx);
              return (
                <div key={plan.id} className="flex items-center justify-between border-b border-border pb-2 last:border-0">
                  <div><p className="text-sm font-medium">{plan.name}</p><p className="text-xs text-muted-foreground">{plan.interval_km ? formatKm(plan.interval_km, false) : "Sem intervalo confirmado"}</p></div>
                  <span className={`text-xs ${evaluation.status === "critical" || evaluation.status === "overdue" ? "text-danger" : "text-muted-foreground"}`}>{evaluation.status === "no_history" || evaluation.status === "needs_verification" ? "Necessita verificação" : evaluation.status.replaceAll("_", " ")}</span>
                </div>
              );
            })}
            {!data.plans.length && <p className="text-sm text-muted-foreground">Gere o plano de manutenção na página Manutenção.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
