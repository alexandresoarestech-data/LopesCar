import { describe, expect, it } from "vitest";
import {
  brandDisplayName,
  brandKeywords,
  engineFromName,
  groupModels,
  matchesQuery,
  modelBase,
  parseYearItem,
  transmissionFromName,
  versionFromName,
  versionKeywords,
} from "@/features/vehicles/domain/catalog";

describe("catálogo FIPE — marcas", () => {
  it("limpa nomes de marca", () => {
    expect(brandDisplayName("VW - VolksWagen")).toBe("Volkswagen");
    expect(brandDisplayName("GM - Chevrolet")).toBe("Chevrolet");
    expect(brandDisplayName("ASTON MARTIN")).toBe("Aston Martin");
    expect(brandDisplayName("Fiat")).toBe("Fiat");
    expect(brandDisplayName("Mercedes-Benz")).toBe("Mercedes-Benz");
    expect(brandKeywords("VW - VolksWagen")).toBe("VW");
  });
});

describe("catálogo FIPE — modelos e versões", () => {
  const tcross = "T-Cross Hig. 250 TSI 1.4 Flex 16V 5p Aut";
  it("extrai modelo-base e versão", () => {
    expect(modelBase(tcross)).toBe("T-Cross");
    expect(versionFromName(tcross)).toBe("Hig. 250 TSI 1.4 Flex 16V 5p Aut");
    expect(versionFromName("T-Cross 200 TSI 1.0  Flex 12V 5p Aut.")).toBe("200 TSI 1.0 Flex 12V 5p Aut.");
  });

  it("agrupa versões por modelo", () => {
    const groups = groupModels([
      { code: "1", name: "T-Cross Sense 200 TSI" },
      { code: "2", name: tcross },
      { code: "3", name: "Polo 1.0 Flex" },
    ]);
    expect(groups).toEqual([
      { base: "Polo", count: 1 },
      { base: "T-Cross", count: 2 },
    ]);
  });

  it("infere motor e câmbio apenas quando o nome explicita", () => {
    expect(engineFromName(tcross)).toBe("1.4 250 TSI");
    expect(engineFromName("Polo 1.0 Flex 12V 5p")).toBe("1.0");
    expect(engineFromName("Fusca")).toBeNull();
    expect(transmissionFromName(tcross)).toBe("automatic");
    expect(transmissionFromName("T-Cross 1.0 TSI Flex 12V 5p Mec.")).toBe("manual");
    expect(transmissionFromName("Corolla XEi 2.0 CVT")).toBe("cvt");
    expect(transmissionFromName("Polo 1.0 Flex 12V 5p")).toBeNull();
  });

  it("lê anos, combustível e zero km", () => {
    expect(parseYearItem({ code: "2025-5", name: "2025 Flex" })).toMatchObject({ modelYear: 2025, fuel: "flex", zeroKm: false, label: "2025 · Flex" });
    expect(parseYearItem({ code: "32000-5", name: "32000 Flex" })).toMatchObject({ modelYear: null, zeroKm: true, label: "Zero km · Flex" });
    expect(parseYearItem({ code: "2010-1", name: "2010 Gasolina" }).fuel).toBe("gasoline");
    expect(parseYearItem({ code: "2008-2", name: "2008 Álcool" }).fuel).toBe("ethanol");
  });

  it("busca sem acento, sem hífen e fora de ordem", () => {
    expect(matchesQuery("T-Cross Hig. 250 TSI", "tcross")).toBe(true);
    expect(matchesQuery("T-Cross Hig. 250 TSI", "hig tcross")).toBe(true);
    expect(matchesQuery("Citroën C3", "citroen")).toBe(true);
    expect(matchesQuery("Polo", "golf")).toBe(false);
  });
});

describe("catálogo FIPE — abreviações", () => {
  it("permite buscar 'highline' e 'automático'", () => {
    const name = "T-Cross Hig. 250 TSI 1.4 Flex 16V 5p Aut";
    expect(matchesQuery(`${name} ${versionKeywords(name)}`, "highline automatico")).toBe(true);
    expect(versionKeywords("Polo 1.0 Flex 12V 5p")).toBe("");
  });
});
