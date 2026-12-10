/**
 * Comparação entre o óleo utilizado e a especificação CONFIRMADA do fabricante.
 * Sem especificação verificada, o resultado é sempre "Informações insuficientes".
 * O sistema nunca escolhe um óleo automaticamente.
 */
export type OilCompatibility = "documented_compatible" | "possible_incompatibility" | "insufficient_information";
export type VerificationStatus = "verified" | "unverified" | "conflicting" | "not_found";

export interface OilRequirement {
  status: VerificationStatus;
  saeViscosity: string | null;
  apiClass: string | null;
  aceaClass: string | null;
  oemApproval: string | null;
  alternativeSpecs: string[];
}

export interface OilUsed {
  saeViscosity: string | null;
  apiClass: string | null;
  aceaClass: string | null;
  oemApproval: string | null;
}

export interface CompatibilityResult {
  result: OilCompatibility;
  reasons: string[];
}

export const UNCONFIRMED_SPEC_MESSAGE =
  "Especificação técnica não confirmada. Consulte o manual do fabricante ou um profissional qualificado.";

export function normalizeSae(v: string | null | undefined): string | null {
  if (!v) return null;
  const m = v.toUpperCase().replace(/\s/g, "").match(/^(\d{1,2})W-?(\d{2})$/);
  return m ? `${m[1]}W-${m[2]}` : null;
}

export function normalizeSpec(v: string | null | undefined): string | null {
  if (!v) return null;
  const s = v.toUpperCase().replace(/\s+/g, " ").replace(/^API\s*/, "").replace(/^ACEA\s*/, "").trim();
  return s || null;
}

function normalizeApproval(v: string | null | undefined): string | null {
  if (!v) return null;
  return v.toUpperCase().replace(/[^A-Z0-9.]/g, "");
}

export function checkOilCompatibility(req: OilRequirement | null, used: OilUsed): CompatibilityResult {
  if (!req || req.status === "not_found" || req.status === "unverified") {
    return { result: "insufficient_information", reasons: [UNCONFIRMED_SPEC_MESSAGE] };
  }
  if (req.status === "conflicting") {
    return {
      result: "insufficient_information",
      reasons: ["Há documentos conflitantes para este veículo. Confirme a versão e a motorização antes de comparar."],
    };
  }

  const reasons: string[] = [];
  let incompatible = false;
  let missing = false;
  const alternatives = new Set(req.alternativeSpecs.map((a) => normalizeSpec(a)).filter(Boolean) as string[]);

  const reqSae = normalizeSae(req.saeViscosity);
  const usedSae = normalizeSae(used.saeViscosity);
  if (reqSae) {
    if (!usedSae) {
      missing = true;
      reasons.push("Viscosidade SAE do óleo utilizado não informada.");
    } else if (usedSae !== reqSae && !alternatives.has(usedSae)) {
      incompatible = true;
      reasons.push(`Viscosidade ${usedSae} difere da especificada (${reqSae}).`);
    } else {
      reasons.push(`Viscosidade ${usedSae} conforme documentação.`);
    }
  }

  for (const [label, reqV, usedV] of [
    ["API", req.apiClass, used.apiClass],
    ["ACEA", req.aceaClass, used.aceaClass],
  ] as const) {
    const r = normalizeSpec(reqV);
    if (!r) continue;
    const u = normalizeSpec(usedV);
    if (!u) {
      missing = true;
      reasons.push(`Classificação ${label} do óleo utilizado não informada.`);
    } else if (u !== r && !alternatives.has(u)) {
      incompatible = true;
      reasons.push(`Classificação ${label} ${u} difere da especificada (${r}). Verifique no manual se classificações superiores são aceitas.`);
    } else {
      reasons.push(`Classificação ${label} ${u} conforme documentação.`);
    }
  }

  const reqOem = normalizeApproval(req.oemApproval);
  if (reqOem) {
    const usedOem = normalizeApproval(used.oemApproval);
    if (!usedOem) {
      missing = true;
      reasons.push(`A montadora exige a homologação ${req.oemApproval}; a homologação do óleo utilizado não foi informada.`);
    } else if (usedOem !== reqOem && !alternatives.has(normalizeSpec(used.oemApproval) ?? "")) {
      incompatible = true;
      reasons.push(`Homologação ${used.oemApproval} difere da exigida (${req.oemApproval}).`);
    } else {
      reasons.push(`Homologação ${used.oemApproval} conforme exigência.`);
    }
  }

  if (!reqSae && !normalizeSpec(req.apiClass) && !normalizeSpec(req.aceaClass) && !reqOem) {
    return { result: "insufficient_information", reasons: ["A especificação cadastrada não contém requisitos comparáveis."] };
  }
  if (incompatible) return { result: "possible_incompatibility", reasons };
  if (missing) return { result: "insufficient_information", reasons };
  return { result: "documented_compatible", reasons };
}

export const COMPATIBILITY_LABEL: Record<OilCompatibility, string> = {
  documented_compatible: "Compatibilidade documentada",
  possible_incompatibility: "Possível incompatibilidade",
  insufficient_information: "Informações insuficientes",
};
