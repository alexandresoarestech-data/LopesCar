/**
 * Regras e estatísticas do hodômetro. Espelha a validação feita no banco
 * (trigger validate_odometer_log) para dar feedback imediato ao usuário.
 * Todas as projeções são ESTIMATIVAS baseadas no histórico disponível.
 */
import { addDays, diffDays, toCivilDate } from "@/lib/utils/dates";

export interface Reading {
  km: number; // km efetivo
  recordedAt: string; // ISO
}

export type ReadingValidation =
  | { ok: true }
  | { ok: false; reason: "negative" | "future" }
  | { ok: false; reason: "decrease"; previousKm: number }
  | { ok: false; reason: "retroactive_conflict"; nextKm: number };

export function validateReading(existing: Reading[], km: number, recordedAt: string, now = new Date()): ReadingValidation {
  if (!Number.isInteger(km) || km < 0) return { ok: false, reason: "negative" };
  const at = Date.parse(recordedAt);
  if (at > now.getTime() + 10 * 60_000) return { ok: false, reason: "future" };

  let prev: number | null = null;
  let next: number | null = null;
  for (const r of existing) {
    const t = Date.parse(r.recordedAt);
    if (t <= at) prev = prev === null ? r.km : Math.max(prev, r.km);
    else next = next === null ? r.km : Math.min(next, r.km);
  }
  if (prev !== null && km < prev) return { ok: false, reason: "decrease", previousKm: prev };
  if (next !== null && km > next) return { ok: false, reason: "retroactive_conflict", nextKm: next };
  return { ok: true };
}

export function readingErrorMessage(v: ReadingValidation): string | null {
  if (v.ok) return null;
  switch (v.reason) {
    case "negative":
      return "Informe uma quilometragem válida (número inteiro, não negativo).";
    case "future":
      return "A data da leitura não pode estar no futuro.";
    case "decrease":
      return `A quilometragem não pode ser menor que a leitura anterior (${v.previousKm.toLocaleString("pt-BR")} km). Se houve erro de digitação, use "Corrigir registro"; se o painel foi trocado, use "Substituição de hodômetro".`;
    case "retroactive_conflict":
      return `Registro retroativo incoerente: existe uma leitura posterior com ${v.nextKm.toLocaleString("pt-BR")} km.`;
  }
}

/** Mapeia códigos de erro do banco em mensagens amigáveis. */
export function mapOdometerDbError(message: string): string | null {
  const m = message.match(/ODOMETER_DECREASE:(\d+)/);
  if (m) return readingErrorMessage({ ok: false, reason: "decrease", previousKm: Number(m[1]) });
  const r = message.match(/ODOMETER_RETROACTIVE_CONFLICT:(\d+)/);
  if (r) return readingErrorMessage({ ok: false, reason: "retroactive_conflict", nextKm: Number(r[1]) });
  if (message.includes("ODOMETER_FUTURE_DATE") || message.includes("FUTURE_")) return "A data não pode estar no futuro.";
  if (message.includes("CORRECTION_REASON_REQUIRED")) return "Informe o motivo da correção.";
  if (message.includes("ODOMETER_IMMUTABLE")) return "Registros de hodômetro não podem ser editados; use a correção auditada.";
  return null;
}

export interface UsageStats {
  dailyAvgKm: number | null;
  weeklyAvgKm: number | null;
  monthlyAvgKm: number | null;
  windowDays: number | null;
  projections: { days: number; km: number }[] | null;
  insufficient: boolean;
}

/** Janela de cálculo da média e requisito mínimo de dados. */
export const USAGE_WINDOW_DAYS = 120;
export const MIN_SPAN_DAYS = 7;

export function computeUsageStats(readings: Reading[], currentKm: number, today: string): UsageStats {
  const sorted = [...readings].sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  const windowStart = addDays(today, -USAGE_WINDOW_DAYS);
  const inWindow = sorted.filter((r) => toCivilDate(r.recordedAt) >= windowStart);
  // usa a última leitura antes da janela como âncora, se existir
  const anchor = [...sorted].reverse().find((r) => toCivilDate(r.recordedAt) < windowStart);
  const series = anchor ? [anchor, ...inWindow] : inWindow;

  const empty: UsageStats = {
    dailyAvgKm: null, weeklyAvgKm: null, monthlyAvgKm: null, windowDays: null, projections: null, insufficient: true,
  };
  if (series.length < 2) return empty;

  const first = series[0];
  const last = series[series.length - 1];
  const span = diffDays(toCivilDate(first.recordedAt), toCivilDate(last.recordedAt));
  if (span < MIN_SPAN_DAYS) return { ...empty, windowDays: span };

  const daily = Math.max(0, (last.km - first.km) / span);
  return {
    dailyAvgKm: daily,
    weeklyAvgKm: daily * 7,
    monthlyAvgKm: daily * 30.4375,
    windowDays: span,
    projections: [30, 60, 90].map((d) => ({ days: d, km: Math.round(currentKm + daily * d) })),
    insufficient: false,
  };
}

/** Km percorridos desde uma data (interpolação pela leitura âncora mais próxima). */
export function kmSince(readings: Reading[], currentKm: number, sinceCivil: string): number | null {
  const sorted = [...readings].sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt));
  const before = [...sorted].reverse().find((r) => toCivilDate(r.recordedAt) < sinceCivil);
  const firstInside = sorted.find((r) => toCivilDate(r.recordedAt) >= sinceCivil);
  const base = before ?? firstInside;
  if (!base) return null;
  return Math.max(0, currentKm - base.km);
}

export function estimateDateForKm(targetKm: number, currentKm: number, dailyAvgKm: number | null, today: string): string | null {
  if (!dailyAvgKm || dailyAvgKm <= 0) return null;
  if (targetKm <= currentKm) return today;
  return addDays(today, Math.ceil((targetKm - currentKm) / dailyAvgKm));
}

export function daysSince(iso: string | null, today: string): number | null {
  if (!iso) return null;
  return diffDays(toCivilDate(iso), today);
}
