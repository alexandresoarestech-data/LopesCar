/**
 * Rodízio municipal de veículos — regras determinísticas, sem dependência de rede.
 *
 * Só entram aqui cidades com regra oficial conhecida. Para qualquer outra cidade
 * o app informa que não há rodízio cadastrado, sem presumir nada.
 */

export type Weekday = 1 | 2 | 3 | 4 | 5; // 1 = segunda … 5 = sexta

export interface TimeWindow {
  start: number; // minutos desde 00:00
  end: number;
}

export interface RodizioRule {
  id: string;
  city: string;
  state: string;
  digitsByWeekday: Record<Weekday, readonly number[]>;
  windows: readonly TimeWindow[];
  area: string;
  penalty: string;
  exemptOnHolidays: boolean;
  /** feriados fixos (MM-DD) em que o rodízio não vale */
  fixedHolidays: readonly string[];
  /** feriados móveis, em dias relativos ao Domingo de Páscoa */
  easterHolidays: readonly { offset: number; name: string }[];
  source: { name: string; url: string };
  notes: readonly string[];
}

export const WEEKDAY_LABEL: Record<Weekday, string> = {
  1: "Segunda-feira",
  2: "Terça-feira",
  3: "Quarta-feira",
  4: "Quinta-feira",
  5: "Sexta-feira",
};

export const WEEKDAY_SHORT: Record<Weekday, string> = { 1: "Seg", 2: "Ter", 3: "Qua", 4: "Qui", 5: "Sex" };

const SAO_PAULO: RodizioRule = {
  id: "sp-sao-paulo",
  city: "São Paulo",
  state: "SP",
  digitsByWeekday: { 1: [1, 2], 2: [3, 4], 3: [5, 6], 4: [7, 8], 5: [9, 0] },
  windows: [
    { start: 7 * 60, end: 10 * 60 },
    { start: 17 * 60, end: 20 * 60 },
  ],
  area: "Centro Expandido (região delimitada pelo minianel viário)",
  penalty: "Infração média: multa de R$ 130,16 e 4 pontos na CNH.",
  exemptOnHolidays: true,
  // nacionais + aniversário da cidade (25/01) + Revolução Constitucionalista (09/07)
  fixedHolidays: ["01-01", "01-25", "04-21", "05-01", "07-09", "09-07", "10-12", "11-02", "11-15", "11-20", "12-25"],
  easterHolidays: [
    { offset: -2, name: "Sexta-feira Santa" },
    { offset: 60, name: "Corpus Christi" },
  ],
  source: { name: "CET-SP — Companhia de Engenharia de Tráfego", url: "https://www.cetsp.com.br" },
  notes: [
    "Vale de segunda a sexta, exceto feriados.",
    "A CET pode suspender o rodízio em datas específicas (como férias de fim de ano). Confira os avisos oficiais.",
  ],
};

export const RODIZIO_RULES: readonly RodizioRule[] = [SAO_PAULO];

function normalizeText(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase();
}

export function findRodizioRule(city: string | null | undefined, state: string | null | undefined): RodizioRule | null {
  if (!city || !state) return null;
  const c = normalizeText(city);
  const s = state.trim().toUpperCase();
  return RODIZIO_RULES.find((rule) => normalizeText(rule.city) === c && rule.state === s) ?? null;
}

/** Último dígito da placa (padrão antigo ABC1234 e Mercosul ABC1D23). */
export function plateFinalDigit(plate: string | null | undefined): number | null {
  if (!plate) return null;
  const p = plate.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!/^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(p)) return null;
  return Number(p[6]);
}

export function restrictedWeekday(rule: RodizioRule, digit: number): Weekday | null {
  for (const day of [1, 2, 3, 4, 5] as Weekday[]) {
    if (rule.digitsByWeekday[day].includes(digit)) return day;
  }
  return null;
}

// --- calendário -------------------------------------------------------------

interface CivilDay {
  year: number;
  month: number; // 1-12
  day: number;
}

const TZ = "America/Sao_Paulo";

function zonedNow(now: Date): CivilDay & { minutes: number } {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  return { year: get("year"), month: get("month"), day: get("day"), minutes: get("hour") * 60 + get("minute") };
}

function addCivilDays(d: CivilDay, days: number): CivilDay {
  const t = new Date(Date.UTC(d.year, d.month - 1, d.day + days));
  return { year: t.getUTCFullYear(), month: t.getUTCMonth() + 1, day: t.getUTCDate() };
}

function weekdayOf(d: CivilDay): number {
  return new Date(Date.UTC(d.year, d.month - 1, d.day)).getUTCDay(); // 0 = domingo
}

function civilISO(d: CivilDay): string {
  return `${d.year}-${String(d.month).padStart(2, "0")}-${String(d.day).padStart(2, "0")}`;
}

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher). */
export function easterSunday(year: number): CivilDay {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return { year, month, day };
}

export function isRodizioHoliday(rule: RodizioRule, d: CivilDay): boolean {
  if (!rule.exemptOnHolidays) return false;
  const mmdd = civilISO(d).slice(5);
  if (rule.fixedHolidays.includes(mmdd)) return true;
  const easter = easterSunday(d.year);
  return rule.easterHolidays.some((h) => civilISO(addCivilDays(easter, h.offset)) === civilISO(d));
}

// --- status -------------------------------------------------------------------

export interface RodizioOccurrence {
  date: string; // YYYY-MM-DD
  dayOffset: number; // 0 = hoje
  window: TimeWindow;
  minutesUntil: number;
}

export interface RodizioStatus {
  digit: number;
  weekday: Weekday;
  /** a placa está proibida de circular neste momento */
  activeNow: boolean;
  activeWindow: TimeWindow | null;
  /** hoje é o dia da placa, mas é feriado */
  holidayToday: boolean;
  /** hoje é o dia da placa (independentemente do horário) */
  restrictedToday: boolean;
  /** próxima janela de restrição ainda não iniciada */
  next: RodizioOccurrence | null;
}

export function getRodizioStatus(rule: RodizioRule, plate: string | null | undefined, now: Date = new Date()): RodizioStatus | null {
  const digit = plateFinalDigit(plate);
  if (digit === null) return null;
  const weekday = restrictedWeekday(rule, digit);
  if (!weekday) return null;

  const current = zonedNow(now);
  const today: CivilDay = { year: current.year, month: current.month, day: current.day };
  const isToday = weekdayOf(today) === weekday;
  const holidayToday = isToday && isRodizioHoliday(rule, today);
  const restrictedToday = isToday && !holidayToday;
  const activeWindow = restrictedToday
    ? rule.windows.find((w) => current.minutes >= w.start && current.minutes < w.end) ?? null
    : null;

  let next: RodizioOccurrence | null = null;
  for (let offset = 0; offset <= 21 && !next; offset++) {
    const day = addCivilDays(today, offset);
    if (weekdayOf(day) !== weekday || isRodizioHoliday(rule, day)) continue;
    for (const w of rule.windows) {
      const minutesUntil = offset * 1440 + w.start - current.minutes;
      if (minutesUntil > 0) {
        next = { date: civilISO(day), dayOffset: offset, window: w, minutesUntil };
        break;
      }
    }
  }

  return { digit, weekday, activeNow: Boolean(activeWindow), activeWindow, holidayToday, restrictedToday, next };
}

export function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "em 2 h 15 min", "em 3 dias" */
export function formatCountdown(minutes: number): string {
  if (minutes < 60) return `em ${minutes} min`;
  if (minutes < 24 * 60) {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return m ? `em ${h} h ${m} min` : `em ${h} h`;
  }
  const days = Math.round(minutes / 1440);
  return `em ${days} ${days === 1 ? "dia" : "dias"}`;
}

/** Dia da semana atual em Brasília (0 = domingo). */
export function weekdayInBrazil(now: Date = new Date()): number {
  const z = zonedNow(now);
  return weekdayOf({ year: z.year, month: z.month, day: z.day });
}
