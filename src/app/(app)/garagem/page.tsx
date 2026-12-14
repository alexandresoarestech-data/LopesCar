import type { Metadata } from "next";
import { cookies } from "next/headers";
import { requireUser } from "@/features/auth/session";
import { getCoverUrls, getDefaultRegion, listVehicles, resolveActiveVehicleId } from "@/repositories/vehicles";
import { GarageView } from "@/components/garage/garage-view";

export const metadata: Metadata = { title: "Minha garagem" };

export default async function GaragemPage() {
  const user = await requireUser();
  const vehicles = await listVehicles(user.id);
  const cookieStore = await cookies();
  const [activeId, region, covers] = await Promise.all([
    resolveActiveVehicleId(user.id, vehicles, cookieStore.get("gc_vehicle")?.value),
    getDefaultRegion(),
    getCoverUrls(vehicles),
  ]);
  return <GarageView userId={user.id} vehicles={vehicles} covers={covers} activeId={activeId} region={region} />;
}
