import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { FuelLogRow, MaintenancePlanRow, OdometerLogRow, ExpenseRow } from "@/types/db";

export async function getVehicleDashboard(vehicleId: string) {
  const supabase = await createClient();
  const [odometer, fuel, plans, expenses, records] = await Promise.all([
    supabase.from("odometer_logs").select("*").eq("vehicle_id", vehicleId).eq("status", "valid").order("recorded_at", { ascending: false }).limit(20),
    supabase.from("fuel_logs").select("*").eq("vehicle_id", vehicleId).order("fueled_at", { ascending: false }).limit(12),
    supabase.from("maintenance_plans").select("*").eq("vehicle_id", vehicleId).is("archived_at", null).order("criticality"),
    supabase.from("expenses").select("*").eq("vehicle_id", vehicleId).order("expense_date", { ascending: false }).limit(30),
    supabase.from("maintenance_records").select("*").eq("vehicle_id", vehicleId).order("service_date", { ascending: false }).limit(10),
  ]);
  for (const result of [odometer, fuel, plans, expenses, records]) {
    if (result.error) throw result.error;
  }
  return {
    odometer: (odometer.data ?? []) as OdometerLogRow[],
    fuel: (fuel.data ?? []) as FuelLogRow[],
    plans: (plans.data ?? []) as MaintenancePlanRow[],
    expenses: (expenses.data ?? []) as ExpenseRow[],
    records: (records.data ?? []) as unknown as Array<{ id: string; service_date: string; km: number; workshop_name: string | null; total_cents: number }>,
  };
}
