/**
 * Consumo pelo método tanque cheio → tanque cheio.
 *
 * Um "trecho" vai de um abastecimento com tanque cheio até o próximo
 * abastecimento com tanque cheio. Os litros do trecho são a soma de TODOS os
 * abastecimentos posteriores ao primeiro tanque cheio (inclusive os
 * intermediários parciais) até o tanque cheio que fecha o trecho.
 *
 *   Consumo médio = distância percorrida / litros consumidos
 */
export interface FuelEntry {
  id: string;
  km: number; // km efetivo
  liters: number;
  totalCents: number;
  fullTank: boolean;
  fuelType: string;
  fueledAt: string;
}

export interface ConsumptionSegment {
  fromKm: number;
  toKm: number;
  distanceKm: number;
  liters: number;
  costCents: number;
  kml: number;
  fuelType: string; // "mixed" se o trecho misturou combustíveis
  endedAt: string;
}

export interface ConsumptionSummary {
  segments: ConsumptionSegment[];
  avgKml: number | null;
  costPerKmCents: number | null;
  byFuel: Record<string, { avgKml: number; segments: number }>;
  insufficient: boolean;
}

export const MIN_SEGMENTS_FOR_COMPARISON = 2;

export function computeConsumption(entries: FuelEntry[]): ConsumptionSummary {
  const sorted = [...entries].sort((a, b) => a.km - b.km || Date.parse(a.fueledAt) - Date.parse(b.fueledAt));
  const segments: ConsumptionSegment[] = [];

  let anchor: FuelEntry | null = null;
  let liters = 0;
  let cost = 0;
  let types = new Set<string>();

  for (const e of sorted) {
    if (!anchor) {
      if (e.fullTank) anchor = e;
      continue;
    }
    liters += e.liters;
    cost += e.totalCents;
    types.add(e.fuelType);
    if (e.fullTank) {
      const distance = e.km - anchor.km;
      if (distance > 0 && liters > 0) {
        segments.push({
          fromKm: anchor.km,
          toKm: e.km,
          distanceKm: distance,
          liters: round3(liters),
          costCents: cost,
          kml: distance / liters,
          fuelType: types.size === 1 ? [...types][0] : "mixed",
          endedAt: e.fueledAt,
        });
      }
      anchor = e;
      liters = 0;
      cost = 0;
      types = new Set();
    }
  }

  const totalDistance = segments.reduce((a, s) => a + s.distanceKm, 0);
  const totalLiters = segments.reduce((a, s) => a + s.liters, 0);
  const totalCost = segments.reduce((a, s) => a + s.costCents, 0);

  const byFuel: ConsumptionSummary["byFuel"] = {};
  for (const type of new Set(segments.map((s) => s.fuelType))) {
    if (type === "mixed") continue;
    const list = segments.filter((s) => s.fuelType === type);
    const d = list.reduce((a, s) => a + s.distanceKm, 0);
    const l = list.reduce((a, s) => a + s.liters, 0);
    byFuel[type] = { avgKml: d / l, segments: list.length };
  }

  return {
    segments,
    avgKml: totalLiters > 0 ? totalDistance / totalLiters : null,
    costPerKmCents: totalDistance > 0 ? totalCost / totalDistance : null,
    byFuel,
    insufficient: segments.length === 0,
  };
}

/** Comparação gasolina × etanol só quando houver amostras suficientes de ambos. */
export function canCompareFuels(summary: ConsumptionSummary): boolean {
  return (
    (summary.byFuel.gasoline?.segments ?? 0) >= MIN_SEGMENTS_FOR_COMPARISON &&
    (summary.byFuel.ethanol?.segments ?? 0) >= MIN_SEGMENTS_FOR_COMPARISON
  );
}

export function estimatedRangeKm(avgKml: number | null, tankCapacityL: number | null): number | null {
  if (!avgKml || !tankCapacityL) return null;
  return Math.round(avgKml * tankCapacityL);
}

export function averagePriceMils(entries: { liters: number; totalCents: number }[]): number | null {
  const liters = entries.reduce((a, e) => a + e.liters, 0);
  const cents = entries.reduce((a, e) => a + e.totalCents, 0);
  if (!liters) return null;
  return Math.round((cents * 10) / liters);
}

function round3(n: number): number {
  return Math.round(n * 1000) / 1000;
}
