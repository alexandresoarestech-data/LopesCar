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

export interface RegionInfo {
  cep: string;
  city: string;
  state: string;
  neighborhood: string | null;
}

/** Região principal do usuário (endereço padrão), usada para o rodízio. */
export async function getDefaultRegion(): Promise<RegionInfo | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("addresses")
    .select("cep, city, state, neighborhood")
    .eq("is_default", true)
    .maybeSingle();
  if (error) throw error;
  return (data as RegionInfo | null) ?? null;
}

/** URLs assinadas (1 h) das capas — o bucket é privado. */
export async function getCoverUrls(vehicles: Pick<VehicleRow, "id" | "main_photo_path">[]): Promise<Record<string, string>> {
  const withPhoto = vehicles.filter((vehicle) => vehicle.main_photo_path);
  if (!withPhoto.length) return {};
  const supabase = await createClient();
  const { data, error } = await supabase.storage
    .from("vehicle-photos")
    .createSignedUrls(withPhoto.map((vehicle) => vehicle.main_photo_path as string), 3600);
  if (error) return {};
  const out: Record<string, string> = {};
  data.forEach((item, index) => {
    if (item.signedUrl) out[withPhoto[index].id] = item.signedUrl;
  });
  return out;
}

/** Veículo ativo: cookie `gc_vehicle` (escolha recente) com fallback no veículo principal. */
export async function resolveActiveVehicleId(userId: string, vehicles: VehicleRow[], cookieVehicleId: string | undefined): Promise<string | null> {
  if (cookieVehicleId && vehicles.some((vehicle) => vehicle.id === cookieVehicleId)) return cookieVehicleId;
  const primary = await getPrimaryVehicle(userId);
  return primary?.id ?? vehicles[0]?.id ?? null;
}
