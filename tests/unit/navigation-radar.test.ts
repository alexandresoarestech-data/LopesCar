import { describe, expect, it } from "vitest";
import {
  alertLevelFor,
  angleDifference,
  bearingDegrees,
  buildOverpassQuery,
  distanceMeters,
  findUpcomingCamera,
  formatDistance,
  isSpeeding,
  nearestCameras,
  parseDirection,
  parseMaxspeed,
  parseOverpassCameras,
  type SpeedCamera,
} from "@/features/navigation/domain/radar";
import { wazeLinkToFavorite, wazeLiveMapEmbed } from "@/lib/integrations/waze";

// Av. Paulista (aprox.)
const ORIGIN = { lat: -23.5614, lon: -46.6559 };
/** Ponto deslocado `meters` para o norte (lat) ou leste (lon). */
const north = (m: number) => ({ lat: ORIGIN.lat + m / 111_320, lon: ORIGIN.lon });
const south = (m: number) => ({ lat: ORIGIN.lat - m / 111_320, lon: ORIGIN.lon });
const cam = (id: number, p: { lat: number; lon: number }, maxspeed: number | null = 50): SpeedCamera => ({ id, ...p, maxspeed, direction: null });

describe("geometria", () => {
  it("calcula distância em metros", () => {
    expect(distanceMeters(ORIGIN, north(500))).toBeGreaterThan(495);
    expect(distanceMeters(ORIGIN, north(500))).toBeLessThan(505);
  });
  it("calcula rumo", () => {
    expect(bearingDegrees(ORIGIN, north(100))).toBeCloseTo(0, 0);
    expect(bearingDegrees(ORIGIN, south(100))).toBeCloseTo(180, 0);
  });
  it("diferença de ângulos dá a volta no 360", () => {
    expect(angleDifference(350, 10)).toBe(20);
    expect(angleDifference(90, 270)).toBe(180);
  });
});

describe("tags do OpenStreetMap", () => {
  it("lê limites de velocidade", () => {
    expect(parseMaxspeed("60")).toBe(60);
    expect(parseMaxspeed("40 km/h")).toBe(40);
    expect(parseMaxspeed("30 mph")).toBe(48);
    expect(parseMaxspeed("BR:urban")).toBeNull();
    expect(parseMaxspeed(undefined)).toBeNull();
  });
  it("lê direção em graus e pontos cardeais", () => {
    expect(parseDirection("90")).toBe(90);
    expect(parseDirection("NE")).toBe(45);
    expect(parseDirection("forward")).toBeNull();
  });
  it("converte a resposta da Overpass e descarta itens inválidos", () => {
    const cams = parseOverpassCameras({
      elements: [
        { type: "node", id: 1, lat: -23.5, lon: -46.6, tags: { highway: "speed_camera", maxspeed: "60" } },
        { type: "node", id: 1, lat: -23.5, lon: -46.6, tags: { highway: "speed_camera" } },
        { type: "node", id: 2, lat: -23.6, lon: -46.7, tags: { highway: "traffic_signals" } },
        { type: "way", id: 3 },
        { type: "node", id: 4, tags: { highway: "speed_camera" } },
      ],
    });
    expect(cams).toEqual([{ id: 1, lat: -23.5, lon: -46.6, maxspeed: 60, direction: null }]);
    expect(parseOverpassCameras(null)).toEqual([]);
  });
  it("monta a consulta com raio e centro", () => {
    expect(buildOverpassQuery({ lat: -23.55, lon: -46.63 }, 20000)).toContain('node["highway"="speed_camera"](around:20000,-23.55000,-46.63000)');
  });
});

describe("próximo radar", () => {
  const cameras = [cam(1, north(300), 60), cam(2, south(200), 40), cam(3, north(2000))];

  it("com o carro indo para o norte ignora o radar que ficou para trás", () => {
    const up = findUpcomingCamera(cameras, ORIGIN, 0);
    expect(up?.camera.id).toBe(1);
    expect(up?.level).toBe("near");
  });
  it("indo para o sul pega o radar do sul", () => {
    expect(findUpcomingCamera(cameras, ORIGIN, 180)?.camera.id).toBe(2);
  });
  it("parado (sem rumo) pega o mais próximo", () => {
    expect(findUpcomingCamera(cameras, ORIGIN, null)?.camera.id).toBe(2);
  });
  it("não avisa radar longe demais", () => {
    expect(findUpcomingCamera([cam(3, north(2000))], ORIGIN, 0)).toBeNull();
  });
  it("níveis de alerta por distância", () => {
    expect(alertLevelFor(100)).toBe("now");
    expect(alertLevelFor(350)).toBe("near");
    expect(alertLevelFor(700)).toBe("ahead");
  });
  it("ordena os mais próximos", () => {
    expect(nearestCameras(cameras, ORIGIN, 2).map((c) => c.camera.id)).toEqual([2, 1]);
  });
});

describe("apoio de tela", () => {
  it("formata distância", () => {
    expect(formatDistance(347)).toBe("350 m");
    expect(formatDistance(1500)).toBe("1,5 km");
  });
  it("detecta excesso de velocidade", () => {
    expect(isSpeeding(65, 60)).toBe(true);
    expect(isSpeeding(60, 60)).toBe(false);
    expect(isSpeeding(null, 60)).toBe(false);
    expect(isSpeeding(80, null)).toBe(false);
  });
});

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
