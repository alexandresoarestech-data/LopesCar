/**
 * Waze Deep Links oficiais: https://developers.google.com/waze/deeplinks
 * Apenas abre a navegação. O Waze NÃO é usado como fonte de quilometragem,
 * telemetria ou histórico de viagens.
 */
export interface Coordinates {
  latitude: number;
  longitude: number;
}

export function isValidCoordinates(c: Partial<Coordinates> | null | undefined): c is Coordinates {
  return (
    !!c &&
    typeof c.latitude === "number" &&
    typeof c.longitude === "number" &&
    Number.isFinite(c.latitude) &&
    Number.isFinite(c.longitude) &&
    c.latitude >= -90 &&
    c.latitude <= 90 &&
    c.longitude >= -180 &&
    c.longitude <= 180
  );
}

export function wazeLinkFromCoordinates(c: Coordinates, navigate = true): string {
  if (!isValidCoordinates(c)) throw new Error("Coordenadas inválidas para o Waze");
  const params = new URLSearchParams({ ll: `${c.latitude.toFixed(6)},${c.longitude.toFixed(6)}` });
  if (navigate) params.set("navigate", "yes");
  return `https://waze.com/ul?${params.toString().replace("%2C", ",")}`;
}

export function wazeLinkFromQuery(query: string, navigate = true): string {
  const q = query.trim();
  if (!q) throw new Error("Endereço vazio para o Waze");
  const params = new URLSearchParams({ q });
  if (navigate) params.set("navigate", "yes");
  return `https://waze.com/ul?${params.toString()}`;
}

export function wazeLink(target: { coords?: Partial<Coordinates> | null; query?: string | null }): string | null {
  if (isValidCoordinates(target.coords)) return wazeLinkFromCoordinates(target.coords);
  if (target.query && target.query.trim()) return wazeLinkFromQuery(target.query);
  return null;
}

/** Navega até um favorito salvo no app Waze ("home" = Casa, "work" = Trabalho). */
export function wazeLinkToFavorite(favorite: "home" | "work"): string {
  return `https://waze.com/ul?favorite=${favorite}&navigate=yes`;
}

/**
 * Live Map oficial do Waze para iframe: https://developers.google.com/waze/iframe
 * Mostra trânsito e alertas em tempo real. Não faz navegação curva a curva.
 */
export function wazeLiveMapEmbed(
  c: Coordinates,
  zoom = 15,
  { lang = "pt-BR", pin = true }: { lang?: string; pin?: boolean } = {},
): string {
  if (!isValidCoordinates(c)) throw new Error("Coordenadas inválidas para o Waze");
  const z = Math.min(17, Math.max(3, Math.round(zoom)));
  const params = new URLSearchParams({
    zoom: String(z),
    lat: c.latitude.toFixed(6),
    lon: c.longitude.toFixed(6),
  });
  if (pin) params.set("pin", "1");
  return `https://embed.waze.com/${encodeURIComponent(lang)}/iframe?${params.toString()}`;
}

/** Link externo de busca no Google Maps (fallback quando Places não está configurado). */
export function googleMapsSearchLink(query: string, near?: Coordinates | null): string {
  const params = new URLSearchParams({ api: "1", query: near ? `${query} near ${near.latitude},${near.longitude}` : query });
  return `https://www.google.com/maps/search/?${params.toString()}`;
}
