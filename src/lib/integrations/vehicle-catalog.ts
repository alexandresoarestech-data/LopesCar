import "server-only";
import { serverEnv } from "@/config/env";
import { fetchWithTimeout, IntegrationError } from "./http";
import type { CatalogItem } from "@/features/vehicles/domain/catalog";

/**
 * Catálogo de veículos via API FIPE do provedor parallelum (terceiro, não oficial).
 * Plano gratuito: ~1000 requisições/dia por IP — por isso a rota responde com
 * cache de CDN de 24 h. Chave opcional: VEHICLE_CATALOG_API_KEY.
 */
async function getJson<T>(path: string): Promise<T> {
  const { vehicleCatalogUrl, vehicleCatalogKey } = serverEnv();
  const headers: Record<string, string> = { accept: "application/json" };
  if (vehicleCatalogKey) headers["X-Subscription-Token"] = vehicleCatalogKey;
  const res = await fetchWithTimeout(`${vehicleCatalogUrl}/cars${path}`, { headers, timeoutMs: 7000 });
  if (res.status === 404) throw new IntegrationError("Não encontrado no catálogo", 404, "NOT_FOUND");
  if (res.status === 429) throw new IntegrationError("Limite diário do catálogo atingido", 503, "CATALOG_RATE_LIMIT");
  if (!res.ok) throw new IntegrationError("Catálogo de veículos indisponível", 503, "CATALOG_UNAVAILABLE");
  return (await res.json()) as T;
}

function items(data: unknown): CatalogItem[] {
  if (!Array.isArray(data)) throw new IntegrationError("Resposta inesperada do catálogo", 502);
  return data
    .filter((row): row is { code: unknown; name: unknown } => typeof row === "object" && row !== null)
    .map((row) => ({ code: String(row.code), name: String(row.name) }));
}

export async function catalogBrands(): Promise<CatalogItem[]> {
  return items(await getJson("/brands"));
}

export async function catalogModels(brand: string): Promise<CatalogItem[]> {
  return items(await getJson(`/brands/${brand}/models`));
}

export async function catalogYears(brand: string, model: string): Promise<CatalogItem[]> {
  return items(await getJson(`/brands/${brand}/models/${model}/years`));
}

export interface CatalogDetail {
  model: string;
  modelYear: number | null;
  fuel: string | null;
  fipeCode: string | null;
}

export async function catalogDetail(brand: string, model: string, year: string): Promise<CatalogDetail> {
  const data = await getJson<Record<string, unknown>>(`/brands/${brand}/models/${model}/years/${year}`);
  const code = typeof data.codeFipe === "string" && /^\d{6}-\d$/.test(data.codeFipe) ? data.codeFipe : null;
  return {
    model: String(data.model ?? ""),
    modelYear: typeof data.modelYear === "number" && data.modelYear < 3000 ? data.modelYear : null,
    fuel: typeof data.fuel === "string" ? data.fuel : null,
    fipeCode: code,
  };
}
