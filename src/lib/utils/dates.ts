/**
 * Datas: armazenadas em UTC (timestamptz) ou como data civil "YYYY-MM-DD".
 * Apresentação sempre em America/Sao_Paulo.
 */

export const APP_TIME_ZONE = "America/Sao_Paulo";
const DAY_MS = 86_400_000;

const dateFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: APP_TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("pt-BR", {
  timeZone: APP_TIME_ZONE, day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
});
const monthFmt = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", month: "short", year: "2-digit" });

/** Data civil (YYYY-MM-DD) atual em São Paulo. */
export function todayISO(now: Date = new Date()): string {
  return toCivilDate(now);
}

/** Converte um instante em data civil de São Paulo. */
export function toCivilDate(instant: Date | string): string {
  const d = typeof instant === "string" ? new Date(instant) : instant;
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: APP_TIME_ZONE, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function isCivilDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

function civilToUTC(civil: string): number {
  return Date.parse(`${civil}T00:00:00Z`);
}

export function addDays(civil: string, days: number): string {
  return new Date(civilToUTC(civil) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Soma meses preservando o dia quando possível (31/01 + 1 mês → 28 ou 29/02). */
export function addMonths(civil: string, months: number): string {
  const [y, m, d] = civil.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const ny = Math.floor(total / 12);
  const nm = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(ny, nm, 0)).getUTCDate();
  const nd = Math.min(d, lastDay);
  return `${String(ny).padStart(4, "0")}-${String(nm).padStart(2, "0")}-${String(nd).padStart(2, "0")}`;
}

/** Diferença em dias civis (b - a). */
export function diffDays(a: string, b: string): number {
  return Math.round((civilToUTC(b) - civilToUTC(a)) / DAY_MS);
}

export function startOfMonth(civil: string): string {
  return `${civil.slice(0, 7)}-01`;
}

export function startOfYear(civil: string): string {
  return `${civil.slice(0, 4)}-01-01`;
}

export function daysInMonth(civil: string): number {
  const [y, m] = civil.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  if (typeof value === "string" && isCivilDate(value)) {
    const [y, m, d] = value.split("-");
    return `${d}/${m}/${y}`;
  }
  return dateFmt.format(typeof value === "string" ? new Date(value) : value);
}

export function formatDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  return dateTimeFmt.format(typeof value === "string" ? new Date(value) : value);
}

export function formatMonthShort(civil: string): string {
  return monthFmt.format(new Date(`${civil.slice(0, 7)}-01T00:00:00Z`)).replace(".", "");
}

/** Lista de meses (YYYY-MM-01) terminando no mês de `civil`. */
export function lastMonths(civil: string, count: number): string[] {
  const start = startOfMonth(civil);
  return Array.from({ length: count }, (_, i) => addMonths(start, i - (count - 1)));
}

/** Converte data civil + hora local (HH:mm) de São Paulo em ISO UTC. */
export function civilDateTimeToISO(civil: string, time = "12:00"): string {
  // São Paulo não adota horário de verão desde 2019: UTC-03:00.
  return new Date(`${civil}T${time}:00-03:00`).toISOString();
}
