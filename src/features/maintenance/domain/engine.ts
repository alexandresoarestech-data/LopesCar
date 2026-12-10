/**
 * Motor determinístico de manutenção preventiva.
 *
 * Fórmulas:
 *   Próxima km       = km da última manutenção + intervalo em km
 *   Km restante      = próxima km − km atual
 *   Próxima data     = data da última manutenção + intervalo em meses
 *   Dias restantes   = próxima data − hoje
 *   Com limite duplo (km e tempo), vale o PRIMEIRO limite atingido.
 *
 * Os limites de alerta (ex.: 1.000/500/100 km, 30/7 dias) são parâmetros de
 * notificação, não intervalos técnicos.
 */
import { addDays, addMonths, diffDays } from "@/lib/utils/dates";

export type Criticality = "low" | "medium" | "high" | "critical";
export type RuleType = "interval" | "inspection";

export type PlanStatus =
  | "ok" // Em dia
  | "due_soon" // Próximo do vencimento
  | "overdue" // Vencido
  | "critical" // Crítico
  | "awaiting_inspection" // Aguardando inspeção
  | "no_history" // Sem histórico → necessita verificação
  | "needs_verification" // Intervalo não confirmado
  | "not_applicable"; // Não aplicável

export interface PlanInput {
  ruleType: RuleType;
  criticality: Criticality;
  intervalKm: number | null;
  intervalMonths: number | null;
  lastServiceKm: number | null; // km efetivo
  lastServiceDate: string | null; // YYYY-MM-DD
  historyKnown: boolean;
  applicable: boolean;
}

export interface EngineContext {
  currentKm: number; // km efetivo atual
  today: string; // YYYY-MM-DD (São Paulo)
  kmThresholds: number[]; // ex.: [1000, 500, 100]
  dayThresholds: number[]; // ex.: [30, 7]
  dailyAvgKm: number | null; // média diária (para estimar data por km)
}

export interface PlanEvaluation {
  status: PlanStatus;
  nextDueKm: number | null;
  nextDueDate: string | null;
  remainingKm: number | null;
  remainingDays: number | null;
  /** Qual limite vence primeiro. */
  dueBy: "km" | "date" | null;
  /** Data estimada considerando a média de uso (estimativa). */
  estimatedDueDate: string | null;
  /** Menor limite de alerta já atingido (para notificações idempotentes). */
  thresholdHit: { kind: "km" | "days"; value: number } | null;
  /** Fração já consumida do intervalo (0..1+), útil para barras de progresso. */
  progress: number | null;
}

/** Atraso relativo a partir do qual um item vencido vira "crítico". */
export const CRITICAL_OVERDUE_RATIO = 0.2;

const EMPTY: Omit<PlanEvaluation, "status"> = {
  nextDueKm: null,
  nextDueDate: null,
  remainingKm: null,
  remainingDays: null,
  dueBy: null,
  estimatedDueDate: null,
  thresholdHit: null,
  progress: null,
};

export function evaluatePlan(plan: PlanInput, ctx: EngineContext): PlanEvaluation {
  if (!plan.applicable) return { status: "not_applicable", ...EMPTY };

  const hasInterval = (plan.intervalKm ?? 0) > 0 || (plan.intervalMonths ?? 0) > 0;

  if (!hasInterval) {
    // Itens de inspeção sem periodicidade documentada: aguardam inspeção.
    return { status: plan.ruleType === "inspection" ? "awaiting_inspection" : "needs_verification", ...EMPTY };
  }

  if (!plan.historyKnown) {
    return { status: plan.ruleType === "inspection" ? "awaiting_inspection" : "no_history", ...EMPTY };
  }

  const kmDimension = plan.intervalKm && plan.lastServiceKm !== null ? plan.lastServiceKm + plan.intervalKm : null;
  const dateDimension =
    plan.intervalMonths && plan.lastServiceDate ? addMonths(plan.lastServiceDate, plan.intervalMonths) : null;

  if (kmDimension === null && dateDimension === null) {
    // Há intervalo, mas falta o dado de histórico correspondente (ex.: intervalo
    // em km e só a data do último serviço é conhecida).
    return { status: plan.ruleType === "inspection" ? "awaiting_inspection" : "no_history", ...EMPTY };
  }

  const remainingKm = kmDimension !== null ? kmDimension - ctx.currentKm : null;
  const remainingDays = dateDimension !== null ? diffDays(ctx.today, dateDimension) : null;

  // Data estimada para o limite de km, pela média de uso.
  const kmEstimatedDate =
    remainingKm !== null && ctx.dailyAvgKm && ctx.dailyAvgKm > 0
      ? addDays(ctx.today, Math.max(0, Math.ceil(remainingKm / ctx.dailyAvgKm)))
      : null;

  // Primeiro limite atingido
  let dueBy: "km" | "date";
  if (remainingKm !== null && remainingDays !== null) {
    if (remainingKm <= 0 && remainingDays > 0) dueBy = "km";
    else if (remainingDays <= 0 && remainingKm > 0) dueBy = "date";
    else if (remainingKm <= 0 && remainingDays <= 0) {
      dueBy = relativeOverdue(remainingKm, plan.intervalKm!) >= relativeOverdue(remainingDays, monthsToDays(plan.intervalMonths!))
        ? "km"
        : "date";
    } else if (kmEstimatedDate && dateDimension) {
      dueBy = kmEstimatedDate <= dateDimension ? "km" : "date";
    } else {
      // Sem média de uso, compara a fração restante de cada limite.
      dueBy = remainingKm / plan.intervalKm! <= remainingDays / monthsToDays(plan.intervalMonths!) ? "km" : "date";
    }
  } else {
    dueBy = remainingKm !== null ? "km" : "date";
  }

  const estimatedDueDate = [kmEstimatedDate, dateDimension].filter((d): d is string => !!d).sort()[0] ?? null;

  const overdueKm = remainingKm !== null && remainingKm <= 0;
  const overdueDate = remainingDays !== null && remainingDays <= 0;
  const kmSoon = remainingKm !== null && remainingKm <= Math.max(0, ...ctx.kmThresholds);
  const daysSoon = remainingDays !== null && remainingDays <= Math.max(0, ...ctx.dayThresholds);

  let status: PlanStatus = "ok";
  if (overdueKm || overdueDate) {
    const ratio = Math.max(
      remainingKm !== null && plan.intervalKm ? relativeOverdue(remainingKm, plan.intervalKm) : 0,
      remainingDays !== null && plan.intervalMonths ? relativeOverdue(remainingDays, monthsToDays(plan.intervalMonths)) : 0,
    );
    status = plan.criticality === "critical" || ratio >= CRITICAL_OVERDUE_RATIO ? "critical" : "overdue";
  } else if (kmSoon || daysSoon) {
    status = "due_soon";
  }

  const progress = Math.max(
    remainingKm !== null && plan.intervalKm ? 1 - remainingKm / plan.intervalKm : 0,
    remainingDays !== null && plan.intervalMonths ? 1 - remainingDays / monthsToDays(plan.intervalMonths) : 0,
  );

  return {
    status,
    nextDueKm: kmDimension,
    nextDueDate: dateDimension,
    remainingKm,
    remainingDays,
    dueBy,
    estimatedDueDate,
    thresholdHit: computeThresholdHit(remainingKm, remainingDays, ctx),
    progress: Math.max(0, progress),
  };
}

function monthsToDays(months: number): number {
  return Math.round(months * 30.4375);
}

function relativeOverdue(remaining: number, interval: number): number {
  if (remaining > 0 || interval <= 0) return 0;
  return -remaining / interval;
}

function computeThresholdHit(
  remainingKm: number | null,
  remainingDays: number | null,
  ctx: EngineContext,
): PlanEvaluation["thresholdHit"] {
  if ((remainingKm !== null && remainingKm <= 0) || (remainingDays !== null && remainingDays <= 0)) {
    return remainingKm !== null && remainingKm <= 0 ? { kind: "km", value: 0 } : { kind: "days", value: 0 };
  }
  const kmHit =
    remainingKm !== null ? [...ctx.kmThresholds].sort((a, b) => a - b).find((t) => remainingKm <= t) ?? null : null;
  const dayHit =
    remainingDays !== null ? [...ctx.dayThresholds].sort((a, b) => a - b).find((t) => remainingDays <= t) ?? null : null;
  if (kmHit !== null) return { kind: "km", value: kmHit };
  if (dayHit !== null) return { kind: "days", value: dayHit };
  return null;
}

export const STATUS_ORDER: Record<PlanStatus, number> = {
  critical: 0,
  overdue: 1,
  due_soon: 2,
  no_history: 3,
  needs_verification: 4,
  awaiting_inspection: 5,
  ok: 6,
  not_applicable: 7,
};

export function isPending(status: PlanStatus): boolean {
  return status === "critical" || status === "overdue" || status === "due_soon";
}

export function isOverdue(status: PlanStatus): boolean {
  return status === "critical" || status === "overdue";
}
