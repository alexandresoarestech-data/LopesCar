import { cookies } from "next/headers";
import { requireUser } from "@/features/auth/session";
import { getPrimaryVehicle, listVehicles } from "@/repositories/vehicles";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { OilSpecRow } from "@/types/db";

export default async function OleoPage() {
  const user = await requireUser();
  const vehicles = await listVehicles(user.id);
  const primary = await getPrimaryVehicle(user.id);
  const cookieStore = await cookies();
  const cookieId = cookieStore.get("gc_vehicle")?.value;
  const vehicle = cookieId ? vehicles.find((item) => item.id === cookieId) ?? primary : primary;
  if (!vehicle) return <div><h1 className="text-2xl font-semibold">Óleos e fluidos</h1><p className="mt-2 text-sm text-muted-foreground">Cadastre um veículo primeiro.</p></div>;
  const supabase = await createClient();
  const { data } = await supabase.from("oil_specifications").select("*").eq("vehicle_id", vehicle.id).maybeSingle();
  const spec = data as OilSpecRow | null;
  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-semibold">Óleos e fluidos</h1><p className="mt-1 text-sm text-muted-foreground">{vehicle.nickname}</p></div>
      <Card><CardHeader><CardTitle>Especificação do óleo</CardTitle></CardHeader><CardContent>
        {spec ? (
          <div className="grid gap-3 sm:grid-cols-2 text-sm">
            <p><span className="text-muted-foreground">Viscosidade:</span> {spec.sae_viscosity ?? "Não informado"}</p>
            <p><span className="text-muted-foreground">API:</span> {spec.api_class ?? "Não informado"}</p>
            <p><span className="text-muted-foreground">ACEA:</span> {spec.acea_class ?? "Não informado"}</p>
            <p><span className="text-muted-foreground">Homologação OEM:</span> {spec.oem_approval ?? "Não informada"}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Especificação técnica não confirmada. Consulte o manual do fabricante ou um profissional qualificado.</p>
        )}
      </CardContent></Card>
    </div>
  );
}
