/**
 * Interpretação dos nomes do catálogo FIPE (provedor terceiro, não oficial).
 * O catálogo serve para IDENTIFICAR o veículo; nunca é fonte de especificação
 * técnica de manutenção. Tudo o que é inferido do nome fica editável no form.
 */

export type FuelType = "gasoline" | "ethanol" | "flex" | "diesel" | "cng" | "hybrid" | "electric" | "other";
export type Transmission = "manual" | "automatic" | "cvt" | "automated_manual" | "dct" | "other";

export interface CatalogItem {
  code: string;
  name: string;
}

const BRAND_ALIASES: Record<string, string> = {
  "VW - VolksWagen": "Volkswagen",
  "GM - Chevrolet": "Chevrolet",
};

/** "VW - VolksWagen" → "Volkswagen"; "ASTON MARTIN" → "Aston Martin". */
export function brandDisplayName(raw: string): string {
  if (BRAND_ALIASES[raw]) return BRAND_ALIASES[raw];
  let name = raw.includes(" - ") ? raw.split(" - ").slice(1).join(" - ") : raw;
  name = name.trim();
  const letters = name.replace(/[^A-Za-z]/g, "");
  if (letters.length > 3 && letters === letters.toUpperCase()) {
    name = name.toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
  }
  return name;
}

/** Termos de busca extras (ex.: "VW", "GM") para encontrar a marca digitando a sigla. */
export function brandKeywords(raw: string): string {
  return raw.includes(" - ") ? raw.split(" - ")[0] : "";
}

/** Nome-base do modelo: primeira palavra do nome FIPE ("T-Cross Hig. 250 TSI…" → "T-Cross"). */
export function modelBase(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Agrupa as versões FIPE por nome-base, com a contagem de versões. */
export function groupModels(models: CatalogItem[]): { base: string; count: number }[] {
  const map = new Map<string, number>();
  for (const model of models) {
    const base = modelBase(model.name);
    map.set(base, (map.get(base) ?? 0) + 1);
  }
  return [...map.entries()].map(([base, count]) => ({ base, count })).sort((a, b) => a.base.localeCompare(b.base, "pt-BR"));
}

/** Parte do nome FIPE depois do modelo-base, sem espaços duplicados. */
export function versionFromName(name: string, base = modelBase(name)): string {
  const clean = name.replace(/\s+/g, " ").trim();
  const rest = clean.startsWith(base) ? clean.slice(base.length).trim() : clean;
  return rest || clean;
}

/** Motor como aparece no nome FIPE: cilindrada + designação turbo ("1.4 250 TSI"). */
export function engineFromName(name: string): string | null {
  const displacement = name.match(/\b(\d\.\d)\b/)?.[1];
  const turbo = name.match(/\b(\d{3}\s?TSI|TSI|TFSI|THP|GSR|Turbo|TB)\b/i)?.[1];
  const parts = [displacement, turbo?.replace(/\s+/g, " ")].filter(Boolean);
  return parts.length ? parts.join(" ") : null;
}

/** Câmbio quando o nome FIPE explicita ("Aut.", "Mec.", "CVT"); senão, null. */
export function transmissionFromName(name: string): Transmission | null {
  if (/\bCVT\b/i.test(name)) return "cvt";
  if (/\b(DSG|DCT)\b/i.test(name)) return "dct";
  if (/\bAut\b\.?|\bAutom[aá]tic/i.test(name)) return "automatic";
  if (/\bMec\b\.?|\bManual\b/i.test(name)) return "manual";
  return null;
}

/** "2025 Flex" → { modelYear: 2025, fuel: "flex" }; "32000 …" = Zero km. */
export function parseYearItem(item: CatalogItem): { modelYear: number | null; zeroKm: boolean; fuel: FuelType | null; label: string } {
  const [yearPart, ...rest] = item.name.split(" ");
  const year = Number(yearPart);
  const zeroKm = year === 32000;
  const fuel = fuelFromLabel(rest.join(" "));
  const fuelLabel = rest.join(" ");
  return {
    modelYear: zeroKm || !Number.isFinite(year) ? null : year,
    zeroKm,
    fuel,
    label: zeroKm ? `Zero km${fuelLabel ? ` · ${fuelLabel}` : ""}` : `${year}${fuelLabel ? ` · ${fuelLabel}` : ""}`,
  };
}

export function fuelFromLabel(label: string): FuelType | null {
  const l = label.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (!l) return null;
  if (l.includes("flex")) return "flex";
  if (l.includes("hibrido") || l.includes("hybrid")) return "hybrid";
  if (l.includes("eletric")) return "electric";
  if (l.includes("diesel")) return "diesel";
  if (l.includes("alcool") || l.includes("etanol")) return "ethanol";
  if (l.includes("gasolina")) return "gasoline";
  return null;
}

/** Busca sem acento/maiúsculas, aceitando termos fora de ordem ("tcross hig"). */
export function normalizeSearch(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
}

export function matchesQuery(text: string, query: string): boolean {
  const haystack = normalizeSearch(text);
  const compact = haystack.replace(/\s+/g, "");
  return normalizeSearch(query)
    .split(" ")
    .filter(Boolean)
    .every((term) => haystack.includes(term) || compact.includes(term));
}

const ABBREVIATIONS: [RegExp, string][] = [
  [/\bHig\b\.?/i, "Highline"],
  [/\bComfor\b\.?|\bComf\b\.?/i, "Comfortline"],
  [/\bTrend\b\.?/i, "Trendline"],
  [/\bExt\b\.?/i, "Extreme"],
  [/\bAut\b\.?/i, "Automático automatico"],
  [/\bMec\b\.?/i, "Manual mecânico"],
  [/\bPrem\b\.?/i, "Premier"],
  [/\bLtd\b\.?/i, "Limited"],
  [/\bEd\b\./i, "Edition edição"],
];

/** Palavras completas para as abreviações da FIPE ("Hig." → "Highline"), usadas só na busca. */
export function versionKeywords(name: string): string {
  return ABBREVIATIONS.filter(([re]) => re.test(name)).map(([, word]) => word).join(" ");
}
