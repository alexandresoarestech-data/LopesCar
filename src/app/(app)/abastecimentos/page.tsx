import { cookies } from "next/headers";
import { requireUser } from "@/features/auth/session";
import { getPrimaryVehicle, listVehicles } from "@/repositories/vehicles";
import { getVehicleDashboard } from "@/repositories/dashboard";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FuelForm } from "@/components/fuel/fuel-form";
import { formatCents, formatMils } from "@/lib/utils/money";
import { formatLiters, formatKm } from "@/lib/utils/format";

export default async function AbastecimentosPage() {
  const user = await requireUser();
  const vehicles = await listVehicles(user.id);
  const primary = await getPrimaryVehicle(user.id);
  const cookieStore = await cookies();
  const cookieId = cookieStore.get("gc_vehicle")?.value;
  const vehicle = cookieId ? vehicles.find((item) => item.id === cookieId) ?? primary : primary;
  if (!vehicle) return <div><h1 className="text-2xl font-semibold">Abastecimentos</h1><p className="mt-2 text-sm text-muted-foreground">Cadastre um veículo primeiro.</p></div>;
  const data = await getVehicleDashboard(vehicle.id);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold">Abastecimentos</h1><p className="mt-1 text-sm text-muted-foreground">{vehicle.nickname}</p></div>
      <Card><CardHeader><CardTitle>Novo abastecimento</CardTitle></CardHeader><CardContent><FuelForm vehicleId={vehicle.id} /></CardContent></Card>
      <Card><CardHeader><CardTitle>Histórico</CardTitle></CardHeader><CardContent className="space-y-2">
        {data.fuel.map((log) => (
          <div key={log.id} className="flex items-center justify-between border-b border-border py-3 last:border-0">
            <div><p className="font-medium">{formatLiters(log.liters)} · {formatCents(log.total_cents)}</p><p className="text-xs text-muted-foreground">{formatMils(log.price_per_liter_mils)} · {formatKm(log.effective_km)} · {log.station_name ?? "Posto não informado"}</p></div>
            <time className="text-xs text-muted-foreground">{new Date(log.fueled_at).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}</time>
          </div>
        ))}
        {!data.fuel.length && <p className="text-sm text-muted-foreground">Nenhum abastecimento registrado.</p>}
      </CardContent></Card>
    </div>
  );
}
