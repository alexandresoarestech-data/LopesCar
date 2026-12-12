"use client";

import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import type { CircleMarker, LayerGroup, Map as LeafletMap } from "leaflet";
import type { LatLon, SpeedCamera } from "@/features/navigation/domain/radar";

/**
 * Mapa próprio (OpenStreetMap + Leaflet) com os radares e a posição atual.
 * Separado do mapa do Waze: as diretrizes do Waze não permitem misturar a marca
 * dele com mapas de terceiros.
 */
export function RadarMap({ position, cameras, follow, highlightId, onUserPan }: {
  position: LatLon | null;
  cameras: SpeedCamera[];
  follow: boolean;
  highlightId: number | null;
  onUserPan?: () => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const meRef = useRef<CircleMarker | null>(null);
  const camerasLayerRef = useRef<LayerGroup | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const initialCenter = useRef<LatLon | null>(position);
  const onUserPanRef = useRef(onUserPan);
  useEffect(() => {
    onUserPanRef.current = onUserPan;
  }, [onUserPan]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const L = (await import("leaflet")).default;
      if (cancelled || !containerRef.current || mapRef.current) return;
      leafletRef.current = L;
      const start = initialCenter.current ?? { lat: -23.55052, lon: -46.633308 };
      const map = L.map(containerRef.current, { zoomControl: false, attributionControl: true }).setView([start.lat, start.lon], 15);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      L.control.zoom({ position: "bottomright" }).addTo(map);
      camerasLayerRef.current = L.layerGroup().addTo(map);
      map.on("dragstart", () => onUserPanRef.current?.());
      mapRef.current = map;
      setReady(true);
      // Garante tamanho certo depois da animação de layout.
      setTimeout(() => map.invalidateSize(), 150);
    })();
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      meRef.current = null;
      camerasLayerRef.current = null;
    };
  }, []);

  // Radares
  useEffect(() => {
    const L = leafletRef.current;
    const layer = camerasLayerRef.current;
    if (!L || !layer) return;
    layer.clearLayers();
    for (const camera of cameras) {
      const highlighted = camera.id === highlightId;
      L.circleMarker([camera.lat, camera.lon], {
        radius: highlighted ? 11 : 8,
        color: "#ffffff",
        weight: 2,
        fillColor: highlighted ? "#f59e0b" : "#e50914",
        fillOpacity: 0.95,
      })
        .bindTooltip(camera.maxspeed ? `Radar · ${camera.maxspeed} km/h` : "Radar · limite não mapeado", { direction: "top" })
        .addTo(layer);
    }
  }, [cameras, highlightId, ready]);

  // Minha posição
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !position) return;
    if (!meRef.current) {
      meRef.current = L.circleMarker([position.lat, position.lon], {
        radius: 9,
        color: "#ffffff",
        weight: 3,
        fillColor: "#3b82f6",
        fillOpacity: 1,
      }).addTo(map);
    } else {
      meRef.current.setLatLng([position.lat, position.lon]);
    }
    if (follow) map.panTo([position.lat, position.lon], { animate: true });
  }, [position, follow, ready]);

  return <div ref={containerRef} className="size-full bg-[#101012]" aria-label="Mapa de radares" />;
}
