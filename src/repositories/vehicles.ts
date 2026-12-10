import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { VehicleRow } from "@/types/db";

export async function listVehicles(userId: string): Promise<VehicleRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("vehicles")
    .select("*")
    .eq("user_id", userId)
    .is("archived_at", null)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []) as VehicleRow[];
}

export async function getPrimaryVehicle(userId: string): Promise<VehicleRow | null> {
  const supabase = await createClient();
  const { data: setting } = await supabase
    .from("user_settings")
    .select("primary_vehicle_id")
    .eq("user_id", userId)
    .maybeSingle();
  const primaryId = setting?.primary_vehicle_id as string | null;
  const vehicles = await listVehicles(userId);
  if (primaryId) {
    const primary = vehicles.find((vehicle) => vehicle.id === primaryId);
    if (primary) return primary;
  }
  return vehicles[0] ?? null;
}
