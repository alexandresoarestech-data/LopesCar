/**
 * Maintenance Score (0–100)
 *
 * Indicador de ORGANIZAÇÃO do plano de manutenção registrado no app. Não é
 * diagnóstico mecânico nem certificação de segurança do veículo.
 *
 * Considera exclusivamente:
 *   1. Itens cadastrados e vencidos (penalidade por criticidade);
 *   2. Proximidade dos vencimentos (penalidade menor);
 *   3. Criticidade dos itens;
 *   4. Atualização dos registros (idade da última leitura do hodômetro);
 *   5. Cobertura do plano (itens com intervalo e histórico conhecidos).
 */
import type { Criticality, PlanStatus } from "./engine";

export const SCORE_WEIGHTS: Record<Criticality, number> = { critical: 25, high: 15, medium: 8, low: 4 };
export const DUE_SOON_FACTOR = 1 / 3;
export const CRITICAL_STATUS_FACTOR = 1.5;
export const COVERAGE_MAX_PENALTY = 20;
export const STALE_PENALTIES = [
  { days: 90, penalty: 20 },
  { days: 30, penalty: 10 },
] as const;
export const MIN_EVALUATED_ITEMS = 3;

export interface ScoreItem {
  status: PlanStatus;
  criticality: Criticality;
}

export interface ScoreResult {
  score: number | null; // null = Dados insuficientes
  insufficientReason?: string;
  breakdown: {
    overduePenalty: number;
    dueSoonPenalty: number;
    coveragePenalty: number;
    stalePenalty: number;
    evaluatedItems: number;
    applicableItems: number;
    coverage: number; // 0..1
  };
}

export function computeMaintenanceScore(items: ScoreItem[], daysSinceOdometerUpdate: number | null): ScoreResult {
  const applicable = items.filter((i) => i.status !== "not_applicable");
  const evaluated = applicable.filter((i) => ["ok", "due_soon", "overdue", "critical"].includes(i.status));
  const coverage = applicable.length ? evaluated.length / applicable.length : 0;

  const breakdown = {
    overduePenalty: 0,
    dueSoonPenalty: 0,
    coveragePenalty: 0,
    stalePenalty: 0,
    evaluatedItems: evaluated.length,
    applicableItems: applicable.length,
    coverage,
  };

  if (evaluated.length < MIN_EVALUATED_ITEMS) {
    return {
      score: null,
      insufficientReason: `São necessários ao menos ${MIN_EVALUATED_ITEMS} itens com intervalo e histórico confirmados (atualmente ${evaluated.length}).`,
      breakdown,
    };
  }

  for (const item of evaluated) {
    const w = SCORE_WEIGHTS[item.criticality];
    if (item.status === "critical") breakdown.overduePenalty += w * CRITICAL_STATUS_FACTOR;
    else if (item.status === "overdue") breakdown.overduePenalty += w;
    else if (item.status === "due_soon") breakdown.dueSoonPenalty += w * DUE_SOON_FACTOR;
  }

  breakdown.coveragePenalty = (1 - coverage) * COVERAGE_MAX_PENALTY;

  if (daysSinceOdometerUpdate === null) {
    breakdown.stalePenalty = STALE_PENALTIES[0].penalty;
  } else {
    breakdown.stalePenalty = STALE_PENALTIES.find((s) => daysSinceOdometerUpdate > s.days)?.penalty ?? 0;
  }

  const raw =
    100 - breakdown.overduePenalty - breakdown.dueSoonPenalty - breakdown.coveragePenalty - breakdown.stalePenalty;
  return { score: Math.max(0, Math.min(100, Math.round(raw))), breakdown };
}

export function scoreLabel(score: number | null): string {
  if (score === null) return "Dados insuficientes";
  if (score >= 85) return "Plano em dia";
  if (score >= 65) return "Atenção moderada";
  if (score >= 40) return "Atenção necessária";
  return "Pendências importantes";
}
