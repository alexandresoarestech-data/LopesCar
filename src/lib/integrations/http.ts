import "server-only";

export class IntegrationError extends Error {
  constructor(
    message: string,
    public readonly status = 502,
    public readonly code = "INTEGRATION_ERROR",
  ) {
    super(message);
    this.name = "IntegrationError";
  }
}

/** fetch com timeout obrigatório; nunca loga URLs com chaves. */
export async function fetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number } = {},
): Promise<Response> {
  const { timeoutMs = 8000, ...rest } = init;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...rest, signal: controller.signal, cache: "no-store" });
  } catch (error) {
    if ((error as Error).name === "AbortError") {
      throw new IntegrationError("Tempo limite excedido ao consultar serviço externo", 504, "TIMEOUT");
    }
    throw new IntegrationError("Falha de comunicação com serviço externo", 502, "NETWORK");
  } finally {
    clearTimeout(timer);
  }
}
