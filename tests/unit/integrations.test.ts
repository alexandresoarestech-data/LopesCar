import { describe, expect, it } from "vitest";
import { isValidCoordinates, wazeLink, wazeLinkFromCoordinates, wazeLinkFromQuery } from "@/lib/integrations/waze";
import { formatCep, isValidCep, normalizeCep } from "@/lib/validation/cep";
import { checkOilCompatibility, normalizeSae, UNCONFIRMED_SPEC_MESSAGE, type OilRequirement } from "@/features/oil/domain/compatibility";
import { isValidPlate, normalizePlate } from "@/lib/utils/format";

describe("links do Waze", () => {
  it("gera link por coordenadas com navegação", () => {
    expect(wazeLinkFromCoordinates({ latitude: -23.55052, longitude: -46.633308 })).toBe(
      "https://waze.com/ul?ll=-23.550520,-46.633308&navigate=yes",
    );
  });
  it("codifica corretamente buscas por endereço", () => {
    expect(wazeLinkFromQuery("Av. Paulista, 1000 & São Paulo")).toBe(
      "https://waze.com/ul?q=Av.+Paulista%2C+1000+%26+S%C3%A3o+Paulo&navigate=yes",
    );
  });
  it("rejeita coordenadas inválidas", () => {
    expect(isValidCoordinates({ latitude: 91, longitude: 0 })).toBe(false);
    expect(() => wazeLinkFromCoordinates({ latitude: NaN, longitude: 0 })).toThrow();
    expect(wazeLink({ coords: { latitude: 200, longitude: 0 }, query: "" })).toBeNull();
  });
  it("cai para busca textual sem coordenadas", () => {
    expect(wazeLink({ coords: null, query: "Oficina X" })).toContain("q=Oficina+X");
  });
});

describe("CEP", () => {
  it("normaliza e valida", () => {
    expect(normalizeCep("01310-100")).toBe("01310100");
    expect(isValidCep("01310-100")).toBe(true);
    expect(isValidCep("1234")).toBe(false);
    expect(isValidCep("00000-000")).toBe(false);
    expect(formatCep("01310100")).toBe("01310-100");
  });
});

describe("placa", () => {
  it("aceita padrão antigo e Mercosul", () => {
    expect(isValidPlate(normalizePlate("abc-1234"))).toBe(true);
    expect(isValidPlate(normalizePlate("BRA2E19"))).toBe(true);
    expect(isValidPlate("AB12345")).toBe(false);
  });
});

describe("compatibilidade de óleo", () => {
  const verified: OilRequirement = {
    status: "verified", saeViscosity: "5W-30", apiClass: "SP", aceaClass: null, oemApproval: null, alternativeSpecs: [],
  };

  it("sem especificação confirmada → informações insuficientes", () => {
    const r = checkOilCompatibility({ ...verified, status: "unverified" }, { saeViscosity: "5W-30", apiClass: "SP", aceaClass: null, oemApproval: null });
    expect(r.result).toBe("insufficient_information");
    expect(r.reasons[0]).toBe(UNCONFIRMED_SPEC_MESSAGE);
    expect(checkOilCompatibility(null, { saeViscosity: "5W-30", apiClass: null, aceaClass: null, oemApproval: null }).result).toBe("insufficient_information");
  });
  it("documentos conflitantes pedem confirmação", () => {
    const r = checkOilCompatibility({ ...verified, status: "conflicting" }, { saeViscosity: "5W-30", apiClass: "SP", aceaClass: null, oemApproval: null });
    expect(r.result).toBe("insufficient_information");
    expect(r.reasons[0]).toMatch(/conflitantes/);
  });
  it("compatibilidade documentada", () => {
    expect(checkOilCompatibility(verified, { saeViscosity: "5w30", apiClass: "API SP", aceaClass: null, oemApproval: null }).result).toBe("documented_compatible");
  });
  it("possível incompatibilidade por viscosidade", () => {
    expect(checkOilCompatibility(verified, { saeViscosity: "10W-40", apiClass: "SP", aceaClass: null, oemApproval: null }).result).toBe("possible_incompatibility");
  });
  it("alternativa oficialmente permitida é aceita", () => {
    expect(checkOilCompatibility({ ...verified, alternativeSpecs: ["0W-30"] }, { saeViscosity: "0W-30", apiClass: "SP", aceaClass: null, oemApproval: null }).result).toBe("documented_compatible");
  });
  it("homologação exigida e não informada → insuficiente", () => {
    expect(checkOilCompatibility({ ...verified, oemApproval: "VW 508 00" }, { saeViscosity: "5W-30", apiClass: "SP", aceaClass: null, oemApproval: null }).result).toBe("insufficient_information");
    expect(checkOilCompatibility({ ...verified, oemApproval: "VW 508 00" }, { saeViscosity: "5W-30", apiClass: "SP", aceaClass: null, oemApproval: "VW 502 00" }).result).toBe("possible_incompatibility");
  });
  it("normaliza SAE", () => {
    expect(normalizeSae("5w 30")).toBe("5W-30");
    expect(normalizeSae("xyz")).toBeNull();
  });
});
