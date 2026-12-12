/**
 * Radares fixos (fiscalização de velocidade) a partir do OpenStreetMap.
 * Tag oficial: highway=speed_camera (https://wiki.openstreetmap.org/wiki/Tag:highway=speed_camera)
 *
 * Funções puras: sem acesso a rede, DOM ou relógio. A tela /navegar usa
 * estas funções com a posição do GPS do aparelho.
 */

export interface LatLon {
  lat: number;
  lon: number;
}

export interface SpeedCamera extends LatLon {
  id: number;
  /** Limite em km/h, quando mapeado. */
  maxspeed: number | null;
  /** Direção em graus (0 = norte), quando mapeada. */
  direction: number | null;
}

export type AlertLevel = "now" | "near" | "ahead";

export interface UpcomingCamera {
  camera: SpeedCamera;
  distance: number;
  level: AlertLevel;
}

const EARTH_RADIUS_M = 6_371_000;
const toRad = (deg: number) => (deg * Math.PI) / 180;
const toDeg = (rad: number) => (rad * 180) / Math.PI;

/** Distância em metros entre dois pontos (fórmula de haversine). */
export function distanceMeters(a: LatLon, b: LatLon): number {
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Rumo inicial de `from` até `to`, em graus (0–360, 0 = norte). */
export function bearingDegrees(from: LatLon, to: LatLon): number {
  const y = Math.sin(toRad(to.lon - from.lon)) * Math.cos(toRad(to.lat));
  const x =
    Math.cos(toRad(from.lat)) * Math.sin(toRad(to.lat)) -
    Math.sin(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.cos(toRad(to.lon - from.lon));
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

/** Menor diferença entre dois ângulos, em graus (0–180). */
export function angleDifference(a: number, b: number): number {
  const d = Math.abs((((a - b) % 360) + 360) % 360);
  return d > 180 ? 360 - d : d;
}

/** "60", "60 km/h", "40 mph" → km/h. Valores como "BR:urban" ou "none" → null. */
export function parseMaxspeed(value: string | undefined | null): number | null {
  if (!value) return null;
  const match = value.trim().match(/^(\d{1,3})(?:\s*(km\/h|kmh|kph|mph))?$/i);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  return match[2]?.toLowerCase() === "mph" ? Math.round(n * 1.609344) : n;
}

const CARDINALS: Record<string, number> = {
  N: 0, NNE: 22.5, NE: 45, ENE: 67.5, E: 90, ESE: 112.5, SE: 135, SSE: 157.5,
  S: 180, SSW: 202.5, SW: 225, WSW: 247.5, W: 270, WNW: 292.5, NW: 315, NNW: 337.5,
  L: 90, O: 270, NO: 315, SO: 225,
};

/** "90", "NE" → graus. "forward", "both" e afins → null. */
export function parseDirection(value: string | undefined | null): number | null {
  if (!value) return null;
  const v = value.trim().toUpperCase();
  if (/^\d{1,3}(\.\d+)?$/.test(v)) {
    const n = Number(v);
    return n >= 0 && n <= 360 ? n % 360 : null;
  }
  return v in CARDINALS ? CARDINALS[v] : null;
}

/** Consulta Overpass para radares num raio (metros) em volta de um ponto. */
export function buildOverpassQuery(center: LatLon, radiusMeters: number): string {
  const r = Math.round(radiusMeters);
  const lat = center.lat.toFixed(5);
  const lon = center.lon.toFixed(5);
  return `[out:json][timeout:25];node["highway"="speed_camera"](around:${r},${lat},${lon});out body;`;
}

interface OverpassElement {
  type?: string;
  id?: number;
  lat?: number;
  lon?: number;
  tags?: Record<string, string>;
}

/** Converte a resposta da Overpass em radares válidos (descarta lixo e duplicados). */
export function parseOverpassCameras(json: unknown): SpeedCamera[] {
  const elements = (json as { elements?: OverpassElement[] } | null)?.elements;
  if (!Array.isArray(elements)) return [];
  const seen = new Set<number>();
  const cameras: SpeedCamera[] = [];
  for (const el of elements) {
    if (el?.type !== "node" || typeof el.id !== "number") continue;
    if (typeof el.lat !== "number" || typeof el.lon !== "number") continue;
    if (el.tags?.highway !== "speed_camera" || seen.has(el.id)) continue;
    seen.add(el.id);
    cameras.push({
      id: el.id,
      lat: el.lat,
      lon: el.lon,
      maxspeed: parseMaxspeed(el.tags?.maxspeed ?? el.tags?.["maxspeed:forward"] ?? el.tags?.["maxspeed:backward"]),
      direction: parseDirection(el.tags?.direction ?? el.tags?.["camera:direction"]),
    });
  }
  return cameras;
}

export function alertLevelFor(distance: number): AlertLevel {
  if (distance <= 150) return "now";
  if (distance <= 400) return "near";
  return "ahead";
}

export interface UpcomingOptions {
  /** Distância máxima para considerar o radar (m). */
  maxDistance?: number;
  /** Abertura do cone à frente do carro (graus para cada lado). */
  coneDegrees?: number;
}

/**
 * Próximo radar à frente. Com rumo conhecido (carro andando), só conta o que
 * está dentro do cone à frente; parado ou sem rumo, pega o mais próximo.
 * A tag `direction` não é usada para descartar radares: no OSM ela é ambígua
 * e é preferível avisar a mais do que deixar de avisar.
 */
export function findUpcomingCamera(
  cameras: SpeedCamera[],
  position: LatLon,
  heading: number | null,
  options: UpcomingOptions = {},
): UpcomingCamera | null {
  const maxDistance = options.maxDistance ?? 800;
  const cone = options.coneDegrees ?? 45;
  let best: UpcomingCamera | null = null;
  for (const camera of cameras) {
    const distance = distanceMeters(position, camera);
    if (distance > maxDistance) continue;
    if (heading !== null && distance > 30) {
      const bearing = bearingDegrees(position, camera);
      if (angleDifference(bearing, heading) > cone) continue;
    }
    if (!best || distance < best.distance) best = { camera, distance, level: alertLevelFor(distance) };
  }
  return best;
}

/** Radares ordenados por distância, até `limit`. */
export function nearestCameras(cameras: SpeedCamera[], position: LatLon, limit = 5) {
  return cameras
    .map((camera) => ({ camera, distance: distanceMeters(position, camera) }))
    .sort((a, b) => a.distance - b.distance)
    .slice(0, limit);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  return `${(meters / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

/** True quando a velocidade passa do limite (com tolerância opcional em km/h). */
export function isSpeeding(speedKmh: number | null, limit: number | null, tolerance = 0): boolean {
  if (speedKmh === null || limit === null) return false;
  return speedKmh > limit + tolerance;
}
