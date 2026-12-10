"use server";

import { z } from "zod";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { authorize } from "@/features/auth/session";
import { AppError, logServerError, mapDbError, type ActionResult } from "@/lib/errors";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { lookupCep } from "@/lib/integrations/viacep";
import { IntegrationError } from "@/lib/integrations/http";
import { isValidPlate, normalizePlate } from "@/lib/utils/format";
import { isValidCep, normalizeCep } from "@/lib/validation/cep";

const PHOTO_BUCKET = "vehicle-photos";
const uuid = z.uuid("Veículo inválido");

function fail(error: unknown, scope: string): ActionResult<never> {
  if (error instanceof AppError || error instanceof IntegrationError) return { ok: false, error: error.message };
  logServerError(scope, error);
  return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
}

function refreshGarage() {
  revalidatePath("/", "layout");
}

/** Remove todas as fotos do veículo no Storage (pasta {user}/{vehicle}/). */
async function removeVehicleFolder(supabase: Awaited<ReturnType<typeof authorize>>["supabase"], folder: string) {
  const { data } = await supabase.storage.from(PHOTO_BUCKET).list(folder, { limit: 1000 });
  const paths = (data ?? []).map((file) => `${folder}/${file.name}`);
  if (paths.length) await supabase.storage.from(PHOTO_BUCKET).remove(paths);
}

export async function deleteVehicleAction(vehicleId: string): Promise<ActionResult> {
  const id = uuid.safeParse(vehicleId);
  if (!id.success) return { ok: false, error: "Veículo inválido." };
  try {
    const { user, supabase } = await authorize();
    const { data, error } = await supabase.from("vehicles").delete().eq("id", id.data).select("id, nickname");
    if (error) throw error;
    if (!data?.length) throw new AppError("Veículo não encontrado.", 404);

    // Fotos ficam no Storage, fora do cascade do banco: limpa a pasta do veículo.
    await removeVehicleFolder(supabase, `${user.id}/${id.data}`).catch((e) => logServerError("vehicle.photos.cleanup", e));

    // Se era o veículo ativo, escolhe outro (o mais recente) como principal.
    const cookieStore = await cookies();
    if (cookieStore.get("gc_vehicle")?.value === id.data) cookieStore.delete("gc_vehicle");
    const { data: remaining } = await supabase
      .from("vehicles")
      .select("id")
      .is("archived_at", null)
      .order("created_at", { ascending: false })
      .limit(1);
    const { data: settings } = await supabase.from("user_settings").select("primary_vehicle_id").maybeSingle();
    if (!settings?.primary_vehicle_id && remaining?.[0]) {
      await supabase.rpc("set_primary_vehicle", { p_vehicle_id: remaining[0].id });
    }

    refreshGarage();
    return { ok: true, message: `${data[0].nickname} foi removido da garagem.` };
  } catch (error) {
    return fail(error, "vehicle.delete");
  }
}

/** Confirma a capa já enviada pelo navegador ao bucket privado. */
export async function setCoverPhotoAction(vehicleId: string, path: string): Promise<ActionResult> {
  const id = uuid.safeParse(vehicleId);
  if (!id.success) return { ok: false, error: "Veículo inválido." };
  try {
    const { user, supabase } = await authorize();
    const expected = new RegExp(`^${user.id}/${id.data}/cover-[A-Za-z0-9-]{8,64}\\.(webp|jpe?g|png)$`);
    if (!expected.test(path)) throw new AppError("Arquivo de foto inválido.", 400);

    const { data: vehicle, error: readError } = await supabase
      .from("vehicles")
      .select("main_photo_path")
      .eq("id", id.data)
      .single();
    if (readError) throw readError;

    const { error } = await supabase.from("vehicles").update({ main_photo_path: path }).eq("id", id.data);
    if (error) throw error;

    const old = vehicle.main_photo_path as string | null;
    if (old && old !== path) await supabase.storage.from(PHOTO_BUCKET).remove([old]);

    refreshGarage();
    return { ok: true, message: "Foto de capa atualizada." };
  } catch (error) {
    return fail(error, "vehicle.cover.set");
  }
}

export async function removeCoverPhotoAction(vehicleId: string): Promise<ActionResult> {
  const id = uuid.safeParse(vehicleId);
  if (!id.success) return { ok: false, error: "Veículo inválido." };
  try {
    const { supabase } = await authorize();
    const { data: vehicle, error: readError } = await supabase
      .from("vehicles")
      .select("main_photo_path")
      .eq("id", id.data)
      .single();
    if (readError) throw readError;
    const { error } = await supabase.from("vehicles").update({ main_photo_path: null }).eq("id", id.data);
    if (error) throw error;
    if (vehicle.main_photo_path) await supabase.storage.from(PHOTO_BUCKET).remove([vehicle.main_photo_path as string]);
    refreshGarage();
    return { ok: true, message: "Foto de capa removida." };
  } catch (error) {
    return fail(error, "vehicle.cover.remove");
  }
}

export async function updatePlateAction(vehicleId: string, rawPlate: string): Promise<ActionResult> {
  const id = uuid.safeParse(vehicleId);
  if (!id.success) return { ok: false, error: "Veículo inválido." };
  const plate = normalizePlate(rawPlate ?? "");
  if (plate && !isValidPlate(plate)) {
    return { ok: false, error: "Placa inválida. Use o padrão ABC1234 ou Mercosul ABC1D23.", fieldErrors: { plate: "Placa inválida" } };
  }
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.from("vehicles").update({ plate: plate || null }).eq("id", id.data);
    if (error) throw error;
    refreshGarage();
    return { ok: true, message: plate ? "Placa salva." : "Placa removida." };
  } catch (error) {
    return fail(error, "vehicle.plate");
  }
}

/** Define a região principal do usuário a partir do CEP (ViaCEP). */
export async function setRegionAction(rawCep: string): Promise<ActionResult<{ city: string; state: string }>> {
  const cep = normalizeCep(rawCep ?? "");
  if (!isValidCep(cep)) return { ok: false, error: "CEP inválido. Informe os 8 dígitos.", fieldErrors: { cep: "CEP inválido" } };
  try {
    const { supabase } = await authorize();
    await enforceRateLimit(supabase, "cep");
    const address = await lookupCep(cep);
    if (!address || !address.city || !/^[A-Z]{2}$/.test(address.state)) {
      return { ok: false, error: "CEP não encontrado.", fieldErrors: { cep: "CEP não encontrado" } };
    }
    const row = {
      label: "Região principal",
      cep,
      street: address.street || null,
      neighborhood: address.neighborhood || null,
      city: address.city,
      state: address.state,
      latitude: null,
      longitude: null,
      geocode_precision: "none",
      geocoded_at: null,
    };
    const { data: current } = await supabase.from("addresses").select("id").eq("is_default", true).maybeSingle();
    const { error } = current
      ? await supabase.from("addresses").update(row).eq("id", current.id)
      : await supabase.from("addresses").insert({ ...row, is_default: true });
    if (error) throw error;
    refreshGarage();
    return { ok: true, data: { city: address.city, state: address.state }, message: `Região definida: ${address.city}/${address.state}.` };
  } catch (error) {
    return fail(error, "region.set");
  }
}
