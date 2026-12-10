import { mapOdometerDbError } from "@/features/odometer/domain/odometer";

/** Resultado padronizado das Server Actions. */
export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export class AppError extends Error {
  constructor(
    message: string,
    public readonly status = 400,
    public readonly code = "APP_ERROR",
  ) {
    super(message);
    this.name = "AppError";
  }
}

const DB_MESSAGES: Array<[RegExp, string]> = [
  [/VEHICLE_NOT_FOUND/, "Veículo não encontrado."],
  [/DEMO_ALREADY_EXISTS/, "Você já possui um veículo de demonstração."],
  [/PLAN_VEHICLE_MISMATCH/, "Um dos itens do plano não pertence a este veículo."],
  [/ITEMS_REQUIRED/, "Informe ao menos um serviço realizado."],
  [/FUTURE_SERVICE_DATE|FUTURE_DATE/, "A data não pode estar no futuro."],
  [/expenses_unique_source/, "Esta despesa já foi registrada."],
  [/duplicate key/, "Registro duplicado."],
  [/row-level security|permission denied|42501/, "Você não tem permissão para esta operação."],
  [/violates foreign key/, "Referência inválida: o registro relacionado não existe ou não pertence a você."],
  [/violates check constraint/, "Algum valor informado está fora do permitido."],
];

/** Converte erros do banco em mensagens seguras (sem detalhes internos). */
export function mapDbError(error: { message?: string; code?: string } | null | undefined): string {
  const message = error?.message ?? "";
  const odometer = mapOdometerDbError(message);
  if (odometer) return odometer;
  for (const [re, text] of DB_MESSAGES) if (re.test(message) || re.test(error?.code ?? "")) return text;
  return "Não foi possível concluir a operação. Tente novamente.";
}

export function logServerError(scope: string, error: unknown) {
  // Nunca registra segredos: apenas nome e mensagem.
  const e = error as { name?: string; message?: string; code?: string };
  console.error(`[${scope}]`, e?.name ?? "Error", e?.code ?? "", e?.message ?? String(error));
}

export function zodFieldErrors(issues: { path: PropertyKey[]; message: string }[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join(".");
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}
