import { describe, expect, it } from "vitest";
import { wazeLinkToFavorite, wazeLiveMapEmbed } from "@/lib/integrations/waze";

describe("Waze: favoritos e mapa ao vivo", () => {
  it("navega para Casa e Trabalho", () => {
    expect(wazeLinkToFavorite("home")).toBe("https://waze.com/ul?favorite=home&navigate=yes");
    expect(wazeLinkToFavorite("work")).toBe("https://waze.com/ul?favorite=work&navigate=yes");
  });
  it("gera o iframe do Live Map em português", () => {
    expect(wazeLiveMapEmbed({ latitude: -23.55052, longitude: -46.633308 }, 15)).toBe(
      "https://embed.waze.com/pt-BR/iframe?zoom=15&lat=-23.550520&lon=-46.633308&pin=1",
    );
  });
  it("sem alfinete, como a tela inicial do Waze", () => {
    expect(wazeLiveMapEmbed({ latitude: -23.5, longitude: -46.6 }, 16, { pin: false })).not.toContain("pin=");
  });
  it("limita o zoom entre 3 e 17", () => {
    expect(wazeLiveMapEmbed({ latitude: 0, longitude: 0 }, 30)).toContain("zoom=17");
  });
});
