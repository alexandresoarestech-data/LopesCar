import { describe, expect, it } from "vitest";
import {
  computeUsageStats,
  estimateDateForKm,
  kmSince,
  mapOdometerDbError,
  validateReading,
} from "@/features/odometer/domain/odometer";
import { averagePriceMils, canCompareFuels, computeConsumption, estimatedRangeKm, type FuelEntry } from "@/features/fuel/domain/consumption";
import { computeBudgetStatus, costPerKmCents, monthlyAverage, totalCostOfOwnership } from "@/features/finance/domain/finance";
import { formatCents, fuelTotalCents, parseMoneyToCents, parsePriceToMils } from "@/lib/utils/money";
import { estimateTrip } from "@/features/trips/domain/trip";

const readings = [
  { km: 10_000, recordedAt: "2026-09-01T12:00:00Z" },
  { km: 11_000, recordedAt: "2026-10-01T12:00:00Z" },
  { km: 12_200, recordedAt: "2026-11-01T12:00:00Z" },
];
const now = new Date("2026-12-10T12:00:00Z");

describe("validação do hodômetro", () => {
  it("aceita avanço", () => {
    expect(validateReading(readings, 12_500, "2026-12-01T12:00:00Z", now)).toEqual({ ok: true });
  });
  it("bloqueia redução", () => {
    expect(validateReading(readings, 12_000, "2026-12-01T12:00:00Z", now)).toEqual({ ok: false, reason: "decrease", previousKm: 12_200 });
  });
  it("bloqueia negativo e data futura", () => {
    expect(validateReading(readings, -5, "2026-12-01T12:00:00Z", now).ok).toBe(false);
    expect(validateReading(readings, 13_000, "2026-12-12T12:00:00Z", now)).toEqual({ ok: false, reason: "future" });
  });
  it("aceita retroativo coerente e bloqueia incoerente", () => {
    expect(validateReading(readings, 10_500, "2026-09-15T12:00:00Z", now)).toEqual({ ok: true });
    expect(validateReading(readings, 11_500, "2026-09-15T12:00:00Z", now)).toEqual({
      ok: false, reason: "retroactive_conflict", nextKm: 11_000,
    });
  });
  it("traduz erros do banco", () => {
    expect(mapOdometerDbError("ODOMETER_DECREASE:15000")).toMatch(/15\.000 km/);
    expect(mapOdometerDbError("outro erro")).toBeNull();
  });
});

describe("estatísticas e projeções de quilometragem", () => {
  it("média diária e projeções 30/60/90", () => {
    const s = computeUsageStats(readings, 12_200, "2026-12-10");
    expect(s.insufficient).toBe(false);
    // 2200 km em 61 dias
    expect(s.dailyAvgKm).toBeCloseTo(2200 / 61, 5);
    expect(s.projections?.map((p) => p.days)).toEqual([30, 60, 90]);
    expect(s.projections?.[0].km).toBe(Math.round(12_200 + (2200 / 61) * 30));
  });
  it("dados insuficientes com uma leitura", () => {
    expect(computeUsageStats([readings[0]], 10_000, "2026-12-10").insufficient).toBe(true);
  });
  it("km no período e estimativa de data", () => {
    expect(kmSince(readings, 12_200, "2026-10-15")).toBe(1_200);
    expect(estimateDateForKm(12_600, 12_200, 40, "2026-12-10")).toBe("2026-12-20");
    expect(estimateDateForKm(12_600, 12_200, null, "2026-12-10")).toBeNull();
  });
});

describe("consumo de combustível (tanque cheio a tanque cheio)", () => {
  const mk = (id: string, km: number, liters: number, full: boolean, type = "gasoline"): FuelEntry => ({
    id, km, liters, fullTank: full, fuelType: type, totalCents: Math.round(liters * 600), fueledAt: `2026-01-${id.padStart(2, "0")}T00:00:00Z`,
  });

  it("considera abastecimentos intermediários", () => {
    const r = computeConsumption([mk("1", 1000, 40, true), mk("2", 1200, 10, false), mk("3", 1500, 30, true)]);
    expect(r.segments).toHaveLength(1);
    expect(r.segments[0].liters).toBe(40);
    expect(r.avgKml).toBeCloseTo(500 / 40);
  });
  it("insuficiente sem dois tanques cheios", () => {
    expect(computeConsumption([mk("1", 1000, 40, true), mk("2", 1300, 20, false)]).insufficient).toBe(true);
  });
  it("comparação gasolina × etanol exige amostras", () => {
    const r = computeConsumption([
      mk("1", 0, 40, true), mk("2", 500, 40, true), mk("3", 1000, 40, true),
      mk("4", 1350, 40, true, "ethanol"), mk("5", 1700, 40, true, "ethanol"),
    ]);
    expect(r.byFuel.gasoline.segments).toBe(2);
    expect(r.byFuel.ethanol.segments).toBe(2);
    expect(canCompareFuels(r)).toBe(true);
    expect(canCompareFuels(computeConsumption([mk("1", 0, 40, true), mk("2", 500, 40, true)]))).toBe(false);
  });
  it("autonomia e preço médio", () => {
    expect(estimatedRangeKm(12.5, 52)).toBe(650);
    expect(estimatedRangeKm(null, 52)).toBeNull();
    expect(averagePriceMils([{ liters: 10, totalCents: 6299 }])).toBe(6299);
  });
});

describe("cálculos financeiros em centavos", () => {
  it("parse de moeda sem float", () => {
    expect(parseMoneyToCents("1.234,56")).toBe(123456);
    expect(parseMoneyToCents("R$ 10")).toBe(1000);
    expect(parseMoneyToCents("10,5")).toBe(1050);
    expect(parseMoneyToCents("1234.56")).toBe(123456);
    expect(parseMoneyToCents("1.234")).toBe(123400);
    expect(parseMoneyToCents("abc")).toBeNull();
    expect(parseMoneyToCents("1,234")).toBeNull();
  });
  it("0,1 + 0,2 não sofre erro de ponto flutuante", () => {
    expect(parseMoneyToCents("0,10")! + parseMoneyToCents("0,20")!).toBe(30);
  });
  it("preço por litro e total do abastecimento", () => {
    expect(parsePriceToMils("6,299")).toBe(6299);
    expect(parsePriceToMils("6.29")).toBe(6290);
    expect(fuelTotalCents(40.5, 6299)).toBe(25511);
  });
  it("formatação BRL", () => {
    expect(formatCents(123456).replace(/\s/g, " ")).toBe("R$ 1.234,56");
  });
  it("custo por km, média mensal e TCO", () => {
    expect(costPerKmCents(50_000, 1_000)).toBe(50);
    expect(costPerKmCents(50_000, 0)).toBeNull();
    const ex = [
      { amountCents: 10_000, expenseDate: "2026-10-05", categoryCode: "fuel" },
      { amountCents: 20_000, expenseDate: "2026-12-01", categoryCode: "fuel" },
    ];
    expect(monthlyAverage(ex, "2026-12-10")).toBe(10_000);
    expect(totalCostOfOwnership(5_000_000, ex)).toBe(5_030_000);
  });
  it("orçamento com previsão de estouro", () => {
    const s = computeBudgetStatus(100_000, [{ amountCents: 60_000, expenseDate: "2026-12-10", categoryCode: "fuel" }], 0, "2026-12-10");
    expect(s.remainingCents).toBe(40_000);
    expect(s.willOverrun).toBe(true); // 60k em 10 dias → ~186k no mês
    const ok = computeBudgetStatus(100_000, [{ amountCents: 10_000, expenseDate: "2026-12-10", categoryCode: "fuel" }], 0, "2026-12-10");
    expect(ok.willOverrun).toBe(false);
  });
});

describe("viagens", () => {
  it("litros e custo estimados, ida e volta", () => {
    const r = estimateTrip({ plannedDistanceKm: 200, roundTrip: true, consumptionKml: 12.5, fuelPriceMils: 6000, tollsCents: 4000, parkingCents: 0, otherCents: 1000 });
    expect(r.totalDistanceKm).toBe(400);
    expect(r.liters).toBe(32);
    expect(r.fuelCostCents).toBe(19_200);
    expect(r.totalCostCents).toBe(24_200);
  });
  it("sem consumo conhecido não estima", () => {
    expect(estimateTrip({ plannedDistanceKm: 100, roundTrip: false, consumptionKml: null, fuelPriceMils: 6000, tollsCents: 0, parkingCents: 0, otherCents: 0 }).totalCostCents).toBeNull();
  });
});
