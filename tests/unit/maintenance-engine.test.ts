import { describe, expect, it } from "vitest";
import { evaluatePlan, type EngineContext, type PlanInput } from "@/features/maintenance/domain/engine";
import { computeMaintenanceScore } from "@/features/maintenance/domain/score";

const ctx: EngineContext = {
  currentKm: 50_000,
  today: "2026-12-10",
  kmThresholds: [1000, 500, 100],
  dayThresholds: [30, 7],
  dailyAvgKm: 40,
};

const base: PlanInput = {
  ruleType: "interval",
  criticality: "high",
  intervalKm: 10_000,
  intervalMonths: null,
  lastServiceKm: 45_000,
  lastServiceDate: "2026-06-10",
  historyKnown: true,
  applicable: true,
};

describe("vencimento por quilometragem", () => {
  it("calcula próxima km e km restante", () => {
    const r = evaluatePlan(base, ctx);
    expect(r.nextDueKm).toBe(55_000);
    expect(r.remainingKm).toBe(5_000);
    expect(r.status).toBe("ok");
    expect(r.dueBy).toBe("km");
  });

  it("próximo do vencimento dentro do limite de alerta", () => {
    const r = evaluatePlan(base, { ...ctx, currentKm: 54_200 });
    expect(r.remainingKm).toBe(800);
    expect(r.status).toBe("due_soon");
    expect(r.thresholdHit).toEqual({ kind: "km", value: 1000 });
  });

  it("menor limite atingido é reportado", () => {
    const r = evaluatePlan(base, { ...ctx, currentKm: 54_950 });
    expect(r.thresholdHit).toEqual({ kind: "km", value: 100 });
  });

  it("vencido e crítico conforme atraso relativo", () => {
    expect(evaluatePlan(base, { ...ctx, currentKm: 55_500 }).status).toBe("overdue");
    expect(evaluatePlan(base, { ...ctx, currentKm: 57_100 }).status).toBe("critical");
  });

  it("item de criticidade crítica vencido é sempre crítico", () => {
    expect(evaluatePlan({ ...base, criticality: "critical" }, { ...ctx, currentKm: 55_001 }).status).toBe("critical");
  });

  it("estima a data pelo uso médio", () => {
    const r = evaluatePlan(base, ctx);
    // 5000 km / 40 km/dia = 125 dias
    expect(r.estimatedDueDate).toBe("2027-04-14");
  });
});

describe("vencimento por data", () => {
  const byDate: PlanInput = { ...base, intervalKm: null, intervalMonths: 12, lastServiceDate: "2026-01-15" };

  it("calcula próxima data e dias restantes", () => {
    const r = evaluatePlan(byDate, ctx);
    expect(r.nextDueDate).toBe("2027-01-15");
    expect(r.remainingDays).toBe(36);
    expect(r.status).toBe("ok");
    expect(r.dueBy).toBe("date");
  });

  it("próximo do vencimento por dias", () => {
    const r = evaluatePlan(byDate, { ...ctx, today: "2027-01-01" });
    expect(r.status).toBe("due_soon");
    expect(r.thresholdHit).toEqual({ kind: "days", value: 30 });
  });

  it("vencido por data", () => {
    expect(evaluatePlan(byDate, { ...ctx, today: "2027-01-20" }).status).toBe("overdue");
  });

  it("soma de meses trata fim de mês", () => {
    const r = evaluatePlan({ ...byDate, intervalMonths: 1, lastServiceDate: "2026-01-31" }, { ...ctx, today: "2026-02-01" });
    expect(r.nextDueDate).toBe("2026-02-28");
  });
});

describe("primeiro limite atingido", () => {
  const dual: PlanInput = { ...base, intervalMonths: 6, lastServiceDate: "2026-06-20" };

  it("data vence antes da km", () => {
    // km: 5000 restantes (~125 dias); data: 2026-12-20 (10 dias)
    const r = evaluatePlan(dual, ctx);
    expect(r.dueBy).toBe("date");
    expect(r.status).toBe("due_soon");
    expect(r.estimatedDueDate).toBe("2026-12-20");
  });

  it("km vence antes da data", () => {
    const r = evaluatePlan({ ...dual, lastServiceDate: "2026-11-01" }, { ...ctx, currentKm: 54_950 });
    expect(r.dueBy).toBe("km");
  });

  it("vencido por km mesmo com data em dia", () => {
    const r = evaluatePlan({ ...dual, lastServiceDate: "2026-11-01" }, { ...ctx, currentKm: 55_100 });
    expect(r.status).toBe("overdue");
    expect(r.dueBy).toBe("km");
  });
});

describe("histórico desconhecido e regras especiais", () => {
  it("histórico desconhecido não assume que está em dia", () => {
    const r = evaluatePlan({ ...base, historyKnown: false, lastServiceKm: null, lastServiceDate: null }, ctx);
    expect(r.status).toBe("no_history");
    expect(r.remainingKm).toBeNull();
  });

  it("intervalo não informado exige verificação", () => {
    expect(evaluatePlan({ ...base, intervalKm: null, intervalMonths: null }, ctx).status).toBe("needs_verification");
  });

  it("itens de inspeção sem periodicidade aguardam inspeção", () => {
    expect(evaluatePlan({ ...base, ruleType: "inspection", intervalKm: null }, ctx).status).toBe("awaiting_inspection");
  });

  it("não aplicável", () => {
    expect(evaluatePlan({ ...base, applicable: false }, ctx).status).toBe("not_applicable");
  });

  it("intervalo em km sem km do último serviço", () => {
    expect(evaluatePlan({ ...base, lastServiceKm: null }, ctx).status).toBe("no_history");
  });
});

describe("Maintenance Score", () => {
  it("dados insuficientes com poucos itens avaliados", () => {
    const r = computeMaintenanceScore(
      [
        { status: "ok", criticality: "high" },
        { status: "no_history", criticality: "high" },
      ],
      1,
    );
    expect(r.score).toBeNull();
    expect(r.insufficientReason).toMatch(/ao menos 3/);
  });

  it("100 quando tudo em dia, coberto e atualizado", () => {
    const items = Array.from({ length: 4 }, () => ({ status: "ok" as const, criticality: "high" as const }));
    expect(computeMaintenanceScore(items, 2).score).toBe(100);
  });

  it("penaliza vencidos por criticidade, cobertura e hodômetro desatualizado", () => {
    const r = computeMaintenanceScore(
      [
        { status: "ok", criticality: "high" },
        { status: "overdue", criticality: "high" }, // -15
        { status: "due_soon", criticality: "medium" }, // -8/3
        { status: "no_history", criticality: "low" }, // cobertura 3/4 → -5
      ],
      45, // > 30 dias → -10
    );
    expect(r.breakdown.overduePenalty).toBe(15);
    expect(r.breakdown.coveragePenalty).toBe(5);
    expect(r.breakdown.stalePenalty).toBe(10);
    expect(r.score).toBe(Math.round(100 - 15 - 8 / 3 - 5 - 10));
  });

  it("nunca sai do intervalo 0–100", () => {
    const items = Array.from({ length: 6 }, () => ({ status: "critical" as const, criticality: "critical" as const }));
    expect(computeMaintenanceScore(items, 200).score).toBe(0);
  });

  it("ignora itens não aplicáveis", () => {
    const items = [
      ...Array.from({ length: 3 }, () => ({ status: "ok" as const, criticality: "low" as const })),
      { status: "not_applicable" as const, criticality: "critical" as const },
    ];
    expect(computeMaintenanceScore(items, 1).score).toBe(100);
  });
});
