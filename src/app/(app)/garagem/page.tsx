import { requireUser } from "@/features/auth/session";
import { listVehicles } from "@/repositories/vehicles";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { VehicleForm } from "@/components/vehicles/vehicle-form";
import { formatKm } from "@/lib/utils/format";
import { formatPlate } from "@/lib/utils/format";
import { Car } from "lucide-react";
import { GeneratePlanButton } from "@/components/maintenance/generate-plan-button";

export default async function GaragemPage() {
  const user = await requireUser();
  const vehicles = await listVehicles(user.id);
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold">Minha garagem</h1><p className="mt-1 text-sm text-muted-foreground">{vehicles.length} veículo(s)</p></div>
      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="grid gap-3 sm:grid-cols-2">
          {vehicles.map((vehicle) => (
            <Card key={vehicle.id}>
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div><CardTitle>{vehicle.nickname}</CardTitle><CardDescription>{vehicle.brand} {vehicle.model} {vehicle.version ?? ""}</CardDescription></div>
                  <Car className="size-5 text-primary" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-2 gap-2 text-sm"><div><p className="label-caps">Quilometragem</p><p className="gauge-num mt-1">{formatKm(vehicle.current_km)}</p></div><div><p className="label-caps">Placa</p><p className="mt-1">{formatPlate(vehicle.plate)}</p></div></div>
                {vehicle.is_demo && <p className="text-xs text-warning">Veículo de demonstração</p>}
                <GeneratePlanButton vehicleId={vehicle.id} />
              </CardContent>
            </Card>
          ))}
          {!vehicles.length && <Card className="sm:col-span-2"><CardContent className="py-10 text-center text-sm text-muted-foreground">Nenhum veículo cadastrado.</CardContent></Card>}
        </div>
        <Card>
          <CardHeader><CardTitle>Cadastrar veículo</CardTitle></CardHeader>
          <CardContent><VehicleForm /></CardContent>
        </Card>
      </div>
    </div>
  );
}
