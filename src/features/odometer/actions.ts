"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { authorize } from "@/features/auth/session";
import { mapDbError, zodFieldErrors, type ActionResult } from "@/lib/errors";

export async function ingestOdometerAction(formData: FormData): Promise<ActionResult> {
  const parsed = z.object({
    vehicleId: z.uuid(),
    km: z.coerce.number().int().nonnegative(),
    recordedAt: z.string().optional(),
  }).safeParse({
    vehicleId: formData.get("vehicleId"),
    km: formData.get("km"),
    recordedAt: formData.get("recordedAt") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  try {
    const { supabase } = await authorize();
    const recordedAt = parsed.data.recordedAt
      ? new Date(parsed.data.recordedAt).toISOString()
      : new Date().toISOString();
    const { error } = await supabase.rpc("ingest_odometer_reading", {
      p_vehicle_id: parsed.data.vehicleId,
      p_km: parsed.data.km,
      p_recorded_at: recordedAt,
      p_source: "manual",
      p_notes: "Leitura registrada pelo usuário",
    });
    if (error) throw error;
    revalidatePath("/quilometragem");
    revalidatePath("/dashboard");
    return { ok: true, message: "Quilometragem registrada." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}

export async function correctOdometerAction(formData: FormData): Promise<ActionResult> {
  const parsed = z.object({
    logId: z.uuid(),
    km: z.coerce.number().int().nonnegative(),
    reason: z.string().trim().min(3, "Informe o motivo"),
  }).safeParse({ logId: formData.get("logId"), km: formData.get("km"), reason: formData.get("reason") });
  if (!parsed.success) return { ok: false, error: "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.rpc("correct_odometer_log", {
      p_log_id: parsed.data.logId,
      p_new_km: parsed.data.km,
      p_reason: parsed.data.reason,
    });
    if (error) throw error;
    revalidatePath("/quilometragem");
    revalidatePath("/dashboard");
    return { ok: true, message: "Registro corrigido." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}

export async function replaceOdometerAction(formData: FormData): Promise<ActionResult> {
  const parsed = z.object({
    vehicleId: z.uuid(),
    oldKm: z.coerce.number().int().nonnegative(),
    offsetKm: z.coerce.number().int(),
    recordedAt: z.string(),
    reason: z.string().trim().min(3, "Informe o motivo"),
  }).safeParse({
    vehicleId: formData.get("vehicleId"),
    oldKm: formData.get("oldKm"),
    offsetKm: formData.get("offsetKm"),
    recordedAt: formData.get("recordedAt"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) return { ok: false, error: "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.rpc("replace_odometer", {
      p_vehicle_id: parsed.data.vehicleId,
      p_old_km: parsed.data.oldKm,
      p_offset_km: parsed.data.offsetKm,
      p_effective_at: new Date(parsed.data.recordedAt).toISOString(),
      p_reason: parsed.data.reason,
    });
    if (error) throw error;
    revalidatePath("/quilometragem");
    revalidatePath("/dashboard");
    return { ok: true, message: "Troca de painel registrada." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}
