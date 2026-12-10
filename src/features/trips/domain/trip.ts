/**
 * Estimativas de viagem.
 *   Litros estimados = Distância prevista / Consumo médio
 *   Custo estimado   = Litros estimados × Preço por litro + Demais despesas
 */
export interface TripEstimateInput {
  plannedDistanceKm: number;
  roundTrip: boolean;
  consumptionKml: number | null;
  fuelPriceMils: number | null;
  tollsCents: number;
  parkingCents: number;
  otherCents: number;
}

export interface TripEstimate {
  totalDistanceKm: number;
  liters: number | null;
  fuelCostCents: number | null;
  otherCostsCents: number;
  totalCostCents: number | null;
}

export function estimateTrip(input: TripEstimateInput): TripEstimate {
  const distance = input.plannedDistanceKm * (input.roundTrip ? 2 : 1);
  const other = input.tollsCents + input.parkingCents + input.otherCents;
  if (!input.consumptionKml || input.consumptionKml <= 0) {
    return { totalDistanceKm: distance, liters: null, fuelCostCents: null, otherCostsCents: other, totalCostCents: null };
  }
  const liters = distance / input.consumptionKml;
  const fuelCost = input.fuelPriceMils ? Math.round((liters * input.fuelPriceMils) / 10) : null;
  return {
    totalDistanceKm: distance,
    liters: Math.round(liters * 100) / 100,
    fuelCostCents: fuelCost,
    otherCostsCents: other,
    totalCostCents: fuelCost !== null ? fuelCost + other : null,
  };
}

export const PRE_TRIP_CHECKLIST: { key: string; label: string }[] = [
  { key: "oil_level", label: "Verificar nível de óleo" },
  { key: "coolant", label: "Verificar líquido de arrefecimento (motor frio, conforme o fabricante)" },
  { key: "tires", label: "Verificar pneus (calibragem e desgaste)" },
  { key: "spare", label: "Verificar estepe" },
  { key: "brakes", label: "Verificar freios" },
  { key: "lights", label: "Verificar iluminação" },
  { key: "documents", label: "Verificar documentação" },
  { key: "pending_maintenance", label: "Verificar manutenção pendente" },
  { key: "mandatory_equipment", label: "Verificar equipamentos obrigatórios" },
];
