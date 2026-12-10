import { cookies } from "next/headers";
import { requireUser } from "@/features/auth/session";
import { getPrimaryVehicle, listVehicles } from "@/repositories/vehicles";
import { getVehicleDashboard } from "@/repositories/dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { OdometerForm } from "@/components/odometer/odometer-form";
import { formatKm } from "@/lib/utils/format";
import { computeUsageStats } from "@/features/odometer/domain/odometer";

export default async function QuilometragemPage() {
  const user = await requireUser();
  const vehicles = await listVehicles(user.id);
  const primary = await getPrimaryVehicle(user.id);
  const cookieStore = await cookies();
  const cookieId = cookieStore.get("gc_vehicle")?.value;
  const vehicle = cookieId ? vehicles.find((item) => item.id === cookieId) ?? primary : primary;
  if (!vehicle) return <div className="space-y-4"><h1 className="text-2xl font-semibold">Quilometragem</h1><p className="text-sm text-muted-foreground">Cadastre um veículo primeiro.</p></div>;
  const data = await getVehicleDashboard(vehicle.id);
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
  const usage = computeUsageStats(data.odometer.map((row) => ({ km: row.effective_km, recordedAt: row.recorded_at })), vehicle.current_km, today);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold">Quilometragem</h1><p className="mt-1 text-sm text-muted-foreground">{vehicle.nickname}</p></div>
      <Card><CardHeader><CardTitle>Novo registro</CardTitle></CardHeader><CardContent><OdometerForm vehicleId={vehicle.id} /></CardContent></Card>
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Atual", formatKm(vehicle.current_km)], ["Média mensal", usage.insufficient ? "Dados insuficientes" : formatKm(usage.monthlyAvgKm, false)], ["Projeção 30 dias", usage.projections ? formatKm(usage.projections[0].km) : "Dados insuficientes"]].map(([label, value]) => (
          <Card key={label}><CardContent className="py-5"><p className="label-caps">{label}</p><p className="gauge-num mt-2 text-xl">{value}</p></CardContent></Card>
        ))}
      </div>
      <Card><CardHeader><CardTitle>Histórico</CardTitle></CardHeader><CardContent className="space-y-2">
        {data.odometer.map((row) => (
          <div key={row.id} className="flex items-center justify-between border-b border-border py-2 text-sm last:border-0">
            <div><p className="font-medium">{formatKm(row.effective_km)}</p><p className="text-xs text-muted-foreground">{row.source} · {row.notes ?? "Sem observações"}</p></div>
            <time className="text-xs text-muted-foreground">{new Date(row.recorded_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</time>
          </div>
        ))}
      </CardContent></Card>
    </div>
  );
}
