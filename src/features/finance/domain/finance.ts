/**
 * Cálculos financeiros — sempre em centavos inteiros.
 */
import { daysInMonth, startOfMonth } from "@/lib/utils/dates";

export interface ExpenseLite {
  amountCents: number;
  expenseDate: string; // YYYY-MM-DD
  categoryCode: string;
  isImprovement?: boolean;
  recurrence?: "none" | "monthly" | "yearly";
}

export function totalInRange(expenses: ExpenseLite[], from: string, to: string): number {
  return expenses.filter((e) => e.expenseDate >= from && e.expenseDate <= to).reduce((a, e) => a + e.amountCents, 0);
}

export function groupByMonth(expenses: ExpenseLite[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const e of expenses) {
    const m = startOfMonth(e.expenseDate);
    map.set(m, (map.get(m) ?? 0) + e.amountCents);
  }
  return map;
}

export function groupByCategory(expenses: ExpenseLite[]): Map<string, number> {
  const map = new Map<string, number>();
  for (const e of expenses) map.set(e.categoryCode, (map.get(e.categoryCode) ?? 0) + e.amountCents);
  return map;
}

/** Custo por km em centavos (null se a distância for desconhecida/zero). */
export function costPerKmCents(totalCents: number, distanceKm: number | null): number | null {
  if (!distanceKm || distanceKm <= 0) return null;
  return totalCents / distanceKm;
}

/** Média mensal considerando apenas os meses desde a primeira despesa. */
export function monthlyAverage(expenses: ExpenseLite[], today: string): number | null {
  if (!expenses.length) return null;
  const first = expenses.reduce((min, e) => (e.expenseDate < min ? e.expenseDate : min), expenses[0].expenseDate);
  const [fy, fm] = first.split("-").map(Number);
  const [ty, tm] = today.split("-").map(Number);
  const months = (ty - fy) * 12 + (tm - fm) + 1;
  const total = expenses.reduce((a, e) => a + e.amountCents, 0);
  return Math.round(total / Math.max(1, months));
}

/** Custo total de propriedade = valor de aquisição + todas as despesas. */
export function totalCostOfOwnership(acquisitionCents: number | null, expenses: ExpenseLite[]): number {
  return (acquisitionCents ?? 0) + expenses.reduce((a, e) => a + e.amountCents, 0);
}

export interface BudgetStatus {
  budgetCents: number;
  usedCents: number;
  remainingCents: number;
  commitmentsCents: number; // despesas recorrentes ainda não lançadas no mês
  projectedCents: number; // projeção linear do ritmo de gastos + compromissos
  willOverrun: boolean;
  usedRatio: number;
}

export function computeBudgetStatus(
  budgetCents: number,
  monthExpenses: ExpenseLite[],
  recurringCommitmentsCents: number,
  today: string,
): BudgetStatus {
  const used = monthExpenses.reduce((a, e) => a + e.amountCents, 0);
  const day = Number(today.slice(8, 10));
  const dim = daysInMonth(today);
  // Projeção: ritmo dos gastos não recorrentes até hoje, extrapolado ao mês.
  const variable = monthExpenses.filter((e) => (e.recurrence ?? "none") === "none").reduce((a, e) => a + e.amountCents, 0);
  const fixed = used - variable;
  const projected = Math.round(fixed + (variable / Math.max(1, day)) * dim + recurringCommitmentsCents);
  return {
    budgetCents,
    usedCents: used,
    remainingCents: budgetCents - used,
    commitmentsCents: recurringCommitmentsCents,
    projectedCents: projected,
    willOverrun: projected > budgetCents,
    usedRatio: budgetCents > 0 ? used / budgetCents : 0,
  };
}
