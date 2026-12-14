"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { authorize } from "@/features/auth/session";
import { mapDbError, zodFieldErrors, type ActionResult } from "@/lib/errors";
import { cookies } from "next/headers";

const vehicleSchema = z.object({
  nickname: z.string().trim().min(2, "Informe um apelido"),
  brand: z.string().trim().min(1, "Informe a marca"),
  model: z.string().trim().min(1, "Informe o modelo"),
  version: z.string().trim().optional(),
  manufactureYear: z.coerce.number().int().min(1900).max(2100).optional(),
  modelYear: z.coerce.number().int().min(1900).max(2100).optional(),
  engine: z.string().trim().optional(),
  fuelType: z.enum(["gasoline", "ethanol", "flex", "diesel", "cng", "hybrid", "electric", "other"]).optional(),
  transmission: z.enum(["manual", "automatic", "cvt", "automated_manual", "dct", "other"]).optional(),
  plate: z
    .string()
    .transform((value) => value.toUpperCase().replace(/[^A-Z0-9]/g, ""))
    .refine((value) => value === "" || /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(value), "Placa inválida (ABC1234 ou ABC1D23)")
    .optional(),
  fipeCode: z.string().regex(/^\d{6}-\d$/, "Código FIPE inválido").optional(),
  catalogProvider: z.literal("fipe-parallelum").optional(),
  catalogReference: z.string().regex(/^\d{1,6}(\/\d{1,6})?(\/\d{4,5}-\d)?$/, "Referência de catálogo inválida").optional(),
});

export async function createVehicleAction(formData: FormData): Promise<ActionResult> {
  const parsed = vehicleSchema.safeParse({
    nickname: formData.get("nickname"),
    brand: formData.get("brand"),
    model: formData.get("model"),
    version: formData.get("version") || undefined,
    manufactureYear: formData.get("manufactureYear") || undefined,
    modelYear: formData.get("modelYear") || undefined,
    engine: formData.get("engine") || undefined,
    fuelType: formData.get("fuelType") || undefined,
    transmission: formData.get("transmission") || undefined,
    plate: formData.get("plate") || undefined,
    fipeCode: formData.get("fipeCode") || undefined,
    catalogProvider: formData.get("catalogProvider") || undefined,
    catalogReference: formData.get("catalogReference") || undefined,
  });
  if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Revise os campos.", fieldErrors: zodFieldErrors(parsed.error.issues) };
  try {
    const { supabase } = await authorize();
    const { data, error } = await supabase.from("vehicles").insert({
      nickname: parsed.data.nickname,
      brand: parsed.data.brand,
      model: parsed.data.model,
      version: parsed.data.version ?? null,
      manufacture_year: parsed.data.manufactureYear ?? null,
      model_year: parsed.data.modelYear ?? null,
      engine: parsed.data.engine ?? null,
      fuel_type: parsed.data.fuelType ?? null,
      transmission: parsed.data.transmission ?? null,
      plate: parsed.data.plate || null,
      fipe_code: parsed.data.fipeCode ?? null,
      catalog_provider: parsed.data.catalogReference ? parsed.data.catalogProvider ?? null : null,
      catalog_reference: parsed.data.catalogReference ?? null,
    }).select("id").single();
    if (error) throw error;
    await supabase.rpc("set_primary_vehicle", { p_vehicle_id: data.id });
    revalidatePath("/garagem");
    revalidatePath("/dashboard");
    return { ok: true, message: "Veículo cadastrado." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}

export async function createDemoVehicleAction(): Promise<ActionResult> {
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.rpc("create_demo_vehicle");
    if (error) throw error;
    revalidatePath("/garagem");
    revalidatePath("/dashboard");
    revalidatePath("/manutencao");
    return { ok: true, message: "Veículo de demonstração criado." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}

export async function generatePlanAction(vehicleId: string): Promise<ActionResult> {
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.rpc("generate_maintenance_plan", { p_vehicle_id: vehicleId });
    if (error) throw error;
    revalidatePath("/manutencao");
    return { ok: true, message: "Plano de manutenção gerado." };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}

export async function setActiveVehicleAction(vehicleId: string): Promise<ActionResult> {
  try {
    const { supabase } = await authorize();
    const { error } = await supabase.rpc("set_primary_vehicle", { p_vehicle_id: vehicleId });
    if (error) throw error;
    const cookieStore = await cookies();
    cookieStore.set("gc_vehicle", vehicleId, { path: "/", sameSite: "lax", httpOnly: false });
    revalidatePath("/", "layout");
    return { ok: true };
  } catch (error) {
    return { ok: false, error: mapDbError(error as { message?: string; code?: string }) };
  }
}
