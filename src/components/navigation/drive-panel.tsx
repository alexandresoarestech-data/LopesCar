"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  Clock,
  House,
  LocateFixed,
  MapPinned,
  Navigation,
  Radar,
  RefreshCw,
  Search,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import {
  bearingDegrees,
  buildOverpassQuery,
  distanceMeters,
  findUpcomingCamera,
  formatDistance,
  isSpeeding,
  parseOverpassCameras,
  type LatLon,
  type SpeedCamera,
} from "@/features/navigation/domain/radar";
import { wazeLinkFromQuery, wazeLinkToFavorite, wazeLiveMapEmbed } from "@/lib/integrations/waze";

const RadarMap = dynamic(() => import("./radar-map").then((m) => m.RadarMap), {
  ssr: false,
  loading: () => <div className="size-full animate-pulse bg-[#101012]" />,
});

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.private.coffee/api/interpreter",
];
const FETCH_RADIUS_M = 20_000;
const REFETCH_AFTER_M = 8_000;
const RECENTS_KEY = "gc_nav_recents";
const FALLBACK_CENTER: LatLon = { lat: -23.55052, lon: -46.633308 }; // São Paulo

interface GpsState extends LatLon {
  speedKmh: number | null;
  heading: number | null;
  accuracy: number;
  at: number;
}

type CamerasStatus = "idle" | "loading" | "ok" | "error";

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeStorage(key: string, value: unknown) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* armazenamento indisponível: segue sem lembrar */
  }
}

async function fetchCameras(center: LatLon, signal: AbortSignal): Promise<SpeedCamera[]> {
  const body = `data=${encodeURIComponent(buildOverpassQuery(center, FETCH_RADIUS_M))}`;
  let lastError: unknown = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
        signal,
      });
      if (!res.ok) throw new Error(`Overpass ${res.status}`);
      return parseOverpassCameras(await res.json());
    } catch (error) {
      if (signal.aborted) throw error;
      lastError = error;
    }
  }
  throw lastError ?? new Error("Falha ao buscar radares");
}

export function DrivePanel() {
  const [gps, setGps] = useState<GpsState | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(() =>
    "geolocation" in navigator ? null : "Este aparelho não tem GPS disponível no navegador.",
  );
  const [cameras, setCameras] = useState<SpeedCamera[]>([]);
  const [camerasStatus, setCamerasStatus] = useState<CamerasStatus>("idle");
  const [view, setView] = useState<"waze" | "radares">("waze");
  const [wazeCenter, setWazeCenter] = useState<LatLon | null>(null);
  const [follow, setFollow] = useState(true);
  const [soundOn, setSoundOn] = useState(false);
  const [destination, setDestination] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [recents, setRecents] = useState<string[]>(() => readStorage<string[]>(RECENTS_KEY, []));

  const prevFix = useRef<GpsState | null>(null);
  const audioRef = useRef<AudioContext | null>(null);
  const alerted = useRef<Map<number, Set<string>>>(new Map());
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);
  const fetchCenterRef = useRef<LatLon | null>(null);
  const loadingRef = useRef(false);

  // Busca radares em volta de um ponto (Overpass / OpenStreetMap)
  const loadCameras = useCallback(async (center: LatLon) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    fetchCenterRef.current = center;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30_000);
    setCamerasStatus("loading");
    try {
      setCameras(await fetchCameras(center, controller.signal));
      setCamerasStatus("ok");
    } catch {
      setCamerasStatus("error");
    } finally {
      clearTimeout(timer);
      loadingRef.current = false;
    }
  }, []);

  // Tela sempre ligada enquanto o modo direção estiver aberto
  useEffect(() => {
    const request = async () => {
      try {
        if ("wakeLock" in navigator && document.visibilityState === "visible") {
          wakeLockRef.current = await navigator.wakeLock.request("screen");
        }
      } catch {
        /* sem suporte ou negado */
      }
    };
    request();
    const onVisibility = () => {
      if (document.visibilityState === "visible") request();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      wakeLockRef.current?.release().catch(() => {});
    };
  }, []);

  // GPS
  useEffect(() => {
    if (!("geolocation" in navigator)) return;
    const id = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, speed, heading, accuracy } = pos.coords;
        const here: LatLon = { lat: latitude, lon: longitude };
        const prev = prevFix.current;
        let speedKmh = typeof speed === "number" && Number.isFinite(speed) ? speed * 3.6 : null;
        let course = typeof heading === "number" && Number.isFinite(heading) ? heading : null;
        if (prev) {
          const moved = distanceMeters(prev, here);
          const dt = (pos.timestamp - prev.at) / 1000;
          if (speedKmh === null && dt > 0 && moved > accuracy / 2) speedKmh = (moved / dt) * 3.6;
          if (course === null && moved > 15) course = bearingDegrees(prev, here);
          if (course === null) course = prev.heading;
        }
        // Parado: rumo não confiável
        if (speedKmh !== null && speedKmh < 8) course = null;
        const next: GpsState = { ...here, speedKmh, heading: course, accuracy, at: pos.timestamp };
        prevFix.current = next;
        setGps(next);
        setGpsError(null);
        setWazeCenter((current) => current ?? here);
        // Primeira posição e a cada ~8 km rodados: atualiza a base de radares
        const last = fetchCenterRef.current;
        if (!last || distanceMeters(last, here) > REFETCH_AFTER_M) loadCameras(here);
      },
      (err) => {
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Permita o acesso à localização para ver velocidade e radares."
            : "Não foi possível obter o GPS. Verifique se a localização está ligada.",
        );
      },
      { enableHighAccuracy: true, maximumAge: 1000, timeout: 20_000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [loadCameras]);

  const position: LatLon | null = useMemo(() => (gps ? { lat: gps.lat, lon: gps.lon } : null), [gps]);

  const upcoming = useMemo(
    () => (gps ? findUpcomingCamera(cameras, gps, gps.heading) : null),
    [cameras, gps],
  );
  const speedKmh = gps?.speedKmh !== null && gps?.speedKmh !== undefined ? Math.round(gps.speedKmh) : null;
  const limit = upcoming?.camera.maxspeed ?? null;
  const speeding = isSpeeding(speedKmh, limit);

  // Sons e voz
  const beep = useCallback((times: number, freq: number) => {
    const ctx = audioRef.current;
    if (!ctx) return;
    for (let i = 0; i < times; i++) {
      const start = ctx.currentTime + i * 0.25;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "square";
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.25, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.18);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    }
  }, []);
  const speak = useCallback((text: string) => {
    try {
      if (!("speechSynthesis" in window)) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "pt-BR";
      u.rate = 1.05;
      window.speechSynthesis.speak(u);
    } catch {
      /* sem voz */
    }
  }, []);

  const toggleSound = () => {
    const next = !soundOn;
    setSoundOn(next);
    if (next) {
      // O navegador só libera áudio depois de um toque do usuário.
      try {
        const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioRef.current ??= new Ctx();
        audioRef.current.resume().catch(() => {});
      } catch {
        /* sem áudio */
      }
      beep(1, 880);
      speak("Alertas de radar ligados");
    }
  };

  // Alertas por aproximação (uma vez por nível, por radar)
  useEffect(() => {
    if (!upcoming || upcoming.level === "ahead") return;
    const { camera, level, distance } = upcoming;
    const done = alerted.current.get(camera.id) ?? new Set<string>();
    if (!done.has(level)) {
      done.add(level);
      alerted.current.set(camera.id, done);
      const limitText = camera.maxspeed ? `, limite ${camera.maxspeed}` : "";
      if (soundOn) {
        beep(level === "now" ? 3 : 2, level === "now" ? 1200 : 900);
        speak(level === "near" ? `Radar em ${Math.round(distance / 50) * 50} metros${limitText}` : speeding ? "Reduza a velocidade" : "Radar");
      }
    }
  }, [upcoming, soundOn, speeding, beep, speak]);

  // Esquece radares já passados (> 1 km) para alertar de novo numa próxima passagem
  useEffect(() => {
    if (!gps) return;
    for (const id of alerted.current.keys()) {
      const cam = cameras.find((c) => c.id === id);
      if (!cam || distanceMeters(gps, cam) > 1000) alerted.current.delete(id);
    }
  }, [gps, cameras]);

  // Navegação via Waze (abre o app)
  const go = (url: string) => {
    window.location.href = url;
  };
  const submitDestination = (e: FormEvent) => {
    e.preventDefault();
    const q = destination.trim();
    if (!q) return;
    const nextRecents = [q, ...recents.filter((r) => r.toLowerCase() !== q.toLowerCase())].slice(0, 5);
    setRecents(nextRecents);
    writeStorage(RECENTS_KEY, nextRecents);
    go(wazeLinkFromQuery(q));
  };
  const removeRecent = (r: string) => {
    const next = recents.filter((x) => x !== r);
    setRecents(next);
    writeStorage(RECENTS_KEY, next);
  };

  const wazeSrc = wazeLiveMapEmbed(
    { latitude: (wazeCenter ?? FALLBACK_CENTER).lat, longitude: (wazeCenter ?? FALLBACK_CENTER).lon },
    16,
    { pin: false },
  );

  const recenter = () => {
    if (view === "waze") {
      if (gps) setWazeCenter({ lat: gps.lat, lon: gps.lon });
    } else {
      setFollow(true);
    }
  };

  const floating = "border border-white/10 bg-[#18181b]/95 shadow-lg shadow-black/40 backdrop-blur";

  return (
    <div className="fixed inset-0 z-50 overflow-hidden bg-background text-foreground">
      {/* Mapa em tela cheia, como ao abrir o Waze */}
      <div className="absolute inset-0">
        {view === "waze" ? (
          <iframe
            key={wazeSrc}
            src={wazeSrc}
            title="Waze ao vivo"
            className="size-full border-0"
            allow="geolocation"
            loading="eager"
          />
        ) : (
          <RadarMap
            position={position}
            cameras={cameras}
            follow={follow}
            highlightId={upcoming?.camera.id ?? null}
            onUserPan={() => setFollow(false)}
          />
        )}
      </div>

      {/* Topo: voltar + "Para onde?" */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex flex-col gap-2 p-3 sm:mx-auto sm:max-w-xl">
        <div className="pointer-events-auto flex items-center gap-2">
          <Link
            href="/dashboard"
            className={`flex size-14 shrink-0 items-center justify-center rounded-2xl ${floating}`}
            aria-label="Voltar ao painel"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <form onSubmit={submitDestination} className={`flex h-14 min-w-0 flex-1 items-center gap-2 rounded-2xl pl-4 pr-1.5 ${floating}`}>
            <Search className="size-5 shrink-0 text-muted-foreground" />
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              onFocus={() => setSearchOpen(true)}
              placeholder="Para onde?"
              enterKeyHint="go"
              className="h-full min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
              aria-label="Destino"
            />
            {destination.trim() ? (
              <button type="submit" className="flex h-11 items-center gap-1.5 rounded-xl bg-primary px-3 text-sm font-semibold text-primary-foreground">
                <Navigation className="size-4" /> Navegar
              </button>
            ) : searchOpen ? (
              <button type="button" onClick={() => setSearchOpen(false)} className="flex size-11 items-center justify-center rounded-xl text-muted-foreground" aria-label="Fechar">
                <X className="size-5" />
              </button>
            ) : null}
          </form>
        </div>

        {searchOpen && (
          <div className={`pointer-events-auto space-y-1 rounded-2xl p-2 ${floating}`}>
            <div className="grid grid-cols-2 gap-2">
              <button type="button" onClick={() => go(wazeLinkToFavorite("home"))} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-secondary font-medium">
                <House className="size-5" /> Casa
              </button>
              <button type="button" onClick={() => go(wazeLinkToFavorite("work"))} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-secondary font-medium">
                <Briefcase className="size-5" /> Trabalho
              </button>
            </div>
            {recents.map((r) => (
              <div key={r} className="flex items-center gap-1">
                <button type="button" onClick={() => go(wazeLinkFromQuery(r))} className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 text-left text-sm hover:bg-secondary">
                  <Clock className="size-4 shrink-0 text-muted-foreground" />
                  <span className="truncate">{r}</span>
                </button>
                <button type="button" onClick={() => removeRecent(r)} className="flex size-10 items-center justify-center rounded-lg text-muted-foreground" aria-label={`Remover ${r}`}>
                  <X className="size-4" />
                </button>
              </div>
            ))}
            {!recents.length && <p className="px-3 py-2 text-xs text-muted-foreground">Digite um endereço e toque em Navegar: o Waze abre já com a rota.</p>}
          </div>
        )}

        {gpsError && <p className="pointer-events-auto rounded-2xl border border-danger/40 bg-[#2a0f10]/95 p-3 text-sm text-danger">{gpsError}</p>}
      </div>

      {/* Lateral direita: camadas, centralizar, som */}
      <div className="absolute right-3 top-1/2 z-[1000] flex -translate-y-1/2 flex-col gap-2">
        <button
          type="button"
          onClick={() => setView(view === "waze" ? "radares" : "waze")}
          className={`flex size-14 flex-col items-center justify-center gap-0.5 rounded-2xl text-[10px] font-medium ${floating} ${view === "radares" ? "text-primary" : ""}`}
          aria-label={view === "waze" ? "Ver mapa de radares" : "Ver Waze ao vivo"}
        >
          {view === "waze" ? <Radar className="size-5" /> : <MapPinned className="size-5" />}
          {view === "waze" ? "Radares" : "Waze"}
        </button>
        <button
          type="button"
          onClick={recenter}
          className={`flex size-14 items-center justify-center rounded-2xl ${floating}`}
          aria-label="Centralizar na minha posição"
        >
          <LocateFixed className={`size-5 ${view === "radares" && follow ? "text-primary" : ""}`} />
        </button>
        <button
          type="button"
          onClick={toggleSound}
          className={`flex size-14 items-center justify-center rounded-2xl ${floating} ${soundOn ? "text-success" : "text-muted-foreground"}`}
          aria-label={soundOn ? "Desligar alertas sonoros" : "Ligar alertas sonoros"}
        >
          {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
        </button>
      </div>

      {/* Rodapé: velocímetro + próximo radar */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[1000] flex items-end gap-2 p-3 sm:max-w-lg pb-[max(0.75rem,env(safe-area-inset-bottom))]">
        <div
          className={`pointer-events-auto flex size-24 shrink-0 flex-col items-center justify-center rounded-full border-4 ${speeding ? "border-danger bg-[#2a0f10]" : "border-white/15 bg-[#18181b]"} shadow-lg shadow-black/40`}
          aria-label="Velocidade"
        >
          <span className={`text-4xl font-bold tabular-nums leading-none ${speeding ? "text-danger" : ""}`}>{speedKmh ?? "--"}</span>
          <span className="text-[11px] text-muted-foreground">km/h</span>
        </div>

        {upcoming ? (
          <div
            className={`pointer-events-auto flex min-w-0 flex-1 items-center gap-3 rounded-2xl p-3 shadow-lg shadow-black/40 ${upcoming.level === "ahead" ? "border border-white/10 bg-[#18181b]/95" : "border border-warning/60 bg-[#2b2008]/95 text-warning"}`}
          >
            <span className="flex size-14 shrink-0 items-center justify-center rounded-full border-[5px] border-primary bg-white text-lg font-bold text-black">
              {upcoming.camera.maxspeed ?? "?"}
            </span>
            <div className="min-w-0">
              <p className="flex items-center gap-1 text-xs opacity-80"><Radar className="size-3.5" /> Radar à frente</p>
              <p className="text-2xl font-bold tabular-nums leading-tight">{formatDistance(upcoming.distance)}</p>
            </div>
          </div>
        ) : (
          <div className="pointer-events-auto flex min-w-0 flex-1 items-center gap-2 rounded-2xl border border-white/10 bg-[#18181b]/95 px-4 py-3 text-sm text-muted-foreground shadow-lg shadow-black/40">
            <Radar className={`size-4 shrink-0 ${camerasStatus === "loading" ? "animate-pulse" : ""}`} />
            <span className="truncate">
              {camerasStatus === "loading"
                ? "Buscando radares…"
                : camerasStatus === "error"
                  ? "Sem conexão com a base de radares"
                  : camerasStatus === "ok"
                    ? `Nenhum radar à frente · ${cameras.length} em 20 km`
                    : "Aguardando GPS…"}
            </span>
            {camerasStatus === "error" && position && (
              <button type="button" onClick={() => loadCameras(position)} className="ml-auto flex size-8 items-center justify-center rounded-lg" aria-label="Tentar de novo">
                <RefreshCw className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
