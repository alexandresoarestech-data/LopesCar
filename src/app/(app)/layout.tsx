import { cookies } from "next/headers";
import { requireUser } from "@/features/auth/session";
import { listVehicles, getPrimaryVehicle, getDefaultRegion } from "@/repositories/vehicles";
import { AppShell } from "@/components/app/app-shell";
import { Suspense, type ReactNode } from "react";

async function AppShellWithSession({ children }: { children: ReactNode }) {
  const user = await requireUser();
  const vehicles = await listVehicles(user.id);
  const cookieStore = await cookies();
  const cookieVehicleId = cookieStore.get("gc_vehicle")?.value;
  const [primary, region] = await Promise.all([getPrimaryVehicle(user.id), getDefaultRegion().catch(() => null)]);
  const activeVehicle = cookieVehicleId
    ? vehicles.find((vehicle) => vehicle.id === cookieVehicleId) ?? primary
    : primary;
  return <AppShell vehicles={vehicles} activeVehicle={activeVehicle} region={region}>{children}</AppShell>;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={
      <AppShell vehicles={[]} activeVehicle={null}>
        <div className="h-64 animate-pulse rounded-xl bg-muted" />
      </AppShell>
    }>
      <AppShellWithSession>{children}</AppShellWithSession>
    </Suspense>
  );
}
