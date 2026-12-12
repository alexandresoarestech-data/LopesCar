"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { authorize } from "@/features/auth/session";
import { mapDbError, zodFieldErrors, type ActionResult } from "@/lib/errors";
import { parseMoneyToCents } from "@/lib/utils/money";

export async function updateMaintenancePlanAction(formData: FormData): Promise<ActionResult> {
  const parsed = z.object({
    planId: z.uuid(),
    intervalKm: z.coerce.number().int().positive().optional(),
    intervalMonths: z.coerce.number().int().positive().optional(),
    sourceNote: z.string().trim().optional(),
  }).safeParse({
    planId: formData.get("planId"),
    intervalKm: formData.get("intervalKm") || undefined,
    intervalMonths: formData.get("intervalMonths") || undefined,
    sourceNote: formData.get("sourceNote") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.from("maintenance_plans").update({
      interval_km: parsed.data.intervalKm ?? null,
      interval_months: parsed.data.intervalMonths ?? null,
      interval_source_note: parsed.data.sourceNote ?? null,
    }).eq("id", parsed.data.planId);
    if (error) throw error;
    revalidatePath("/manutencao");
    revalidatePath("/dashboard");
    return { ok: true, message: "Plano atualizado." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}

export async function registerMaintenanceAction(formData: FormData): Promise<ActionResult> {
  const partsValue = formData.get("partsCents");
  const laborValue = formData.get("laborCents");
  const partsCents = typeof partsValue === "string" ? parseMoneyToCents(partsValue) : null;
  const laborCents = typeof laborValue === "string" ? parseMoneyToCents(laborValue) : null;
  const parsed = z.object({
    vehicleId: z.uuid(),
    serviceDate: z.string(),
    km: z.coerce.number().int().nonnegative(),
    workshopName: z.string().trim().optional(),
    partsCents: z.number().int().nonnegative().optional(),
    laborCents: z.number().int().nonnegative().optional(),
    planName: z.string().trim().min(2),
    planId: z.uuid().optional(),
    kind: z.enum(["preventive", "corrective"]).default("preventive"),
    serviceType: z.enum(["replace", "inspect", "adjust", "clean", "lubricate", "test", "other"]).default("replace"),
  }).safeParse({
    vehicleId: formData.get("vehicleId"),
    serviceDate: formData.get("serviceDate"),
    km: formData.get("km"),
    workshopName: formData.get("workshopName") || undefined,
    partsCents: partsCents ?? undefined,
    laborCents: laborCents ?? undefined,
    planName: formData.get("planName"),
    planId: formData.get("planId") || undefined,
    kind: formData.get("kind") || undefined,
    serviceType: formData.get("serviceType") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.rpc("register_maintenance", {
      p: {
        vehicle_id: parsed.data.vehicleId,
        kind: parsed.data.kind,
        service_date: parsed.data.serviceDate,
        km: parsed.data.km,
        workshop_name: parsed.data.workshopName ?? null,
        parts_cents: parsed.data.partsCents ?? 0,
        labor_cents: parsed.data.laborCents ?? 0,
        discount_cents: 0,
        items: [{
          description: parsed.data.planName,
          service_type: parsed.data.serviceType,
          plan_id: parsed.data.planId ?? null,
        }],
      },
    });
    if (error) throw error;
    revalidatePath("/manutencao");
    revalidatePath("/dashboard");
    revalidatePath("/financeiro");
    return { ok: true, message: "Atendimento registrado." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}
