"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { authorize } from "@/features/auth/session";
import { mapDbError, zodFieldErrors, type ActionResult } from "@/lib/errors";
import { fuelTotalCents, parsePriceToMils } from "@/lib/utils/money";

export async function registerFuelAction(formData: FormData): Promise<ActionResult> {
  const liters = Number(formData.get("liters"));
  const priceValue = formData.get("pricePerLiter");
  const priceMils = typeof priceValue === "string" ? parsePriceToMils(priceValue) : null;
  const parsed = z.object({
    vehicleId: z.uuid(),
    fueledAt: z.string(),
    km: z.coerce.number().int().nonnegative(),
    liters: z.number().positive(),
    pricePerLiterMils: z.number().int().positive(),
    stationName: z.string().trim().optional(),
  }).safeParse({
    vehicleId: formData.get("vehicleId"),
    fueledAt: formData.get("fueledAt"),
    km: formData.get("km"),
    liters,
    pricePerLiterMils: priceMils,
    stationName: formData.get("stationName") || undefined,
  });
  if (!parsed.success) return { ok: false, error: "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.rpc("register_fuel_log", {
      p: {
        vehicle_id: parsed.data.vehicleId,
        fueled_at: new Date(parsed.data.fueledAt).toISOString(),
        km: parsed.data.km,
        fuel_type: "gasoline",
        liters: parsed.data.liters,
        price_per_liter_mils: parsed.data.pricePerLiterMils,
        total_cents: fuelTotalCents(parsed.data.liters, parsed.data.pricePerLiterMils),
        full_tank: true,
        station_name: parsed.data.stationName ?? null,
      },
    });
    if (error) throw error;
    revalidatePath("/abastecimentos");
    revalidatePath("/dashboard");
    revalidatePath("/financeiro");
    return { ok: true, message: "Abastecimento registrado." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}
