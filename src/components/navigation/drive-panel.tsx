"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowLeft,
  Briefcase,
  House,
  LocateFixed,
  MapPinned,
  Navigation,
  Radar,
  RefreshCw,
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
  nearestCameras,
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

function formatClock() {
  return new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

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
  const [recents, setRecents] = useState<string[]>(() => readStorage<string[]>(RECENTS_KEY, []));
  const [clock, setClock] = useState(() => formatClock());
  const [flash, setFlash] = useState<string | null>(null);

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

  // Relógio
  useEffect(() => {
    const id = setInterval(() => setClock(formatClock()), 15_000);
    return () => clearInterval(id);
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
  const nearby = useMemo(() => (gps ? nearestCameras(cameras, gps, 4) : []), [cameras, gps]);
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
      const message = level === "near" ? `Radar em ${formatDistance(distance)}${limitText}` : `Radar agora${limitText}`;
      setFlash(message);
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

  useEffect(() => {
    if (!flash) return;
    const id = setTimeout(() => setFlash(null), 6000);
    return () => clearTimeout(id);
  }, [flash]);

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
    15,
  );

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background text-foreground">
      {/* Barra superior */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-border bg-surface px-3">
        <div className="flex items-center gap-2">
          <Link
            href="/dashboard"
            className="flex size-10 items-center justify-center rounded-xl bg-secondary"
            aria-label="Voltar ao painel"
          >
            <ArrowLeft className="size-5" />
          </Link>
          <span className="font-semibold">Modo direção</span>
        </div>
        <div className="flex items-center gap-3 text-sm">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className={`size-2 rounded-full ${gps ? "bg-success" : gpsError ? "bg-danger" : "animate-pulse bg-warning"}`} />
            GPS
          </span>
          <span className="text-lg font-semibold tabular-nums">{clock}</span>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-rows-[minmax(0,1.15fr)_minmax(0,1fr)] landscape:grid-cols-[minmax(300px,36%)_1fr] landscape:grid-rows-1">
        {/* Mapa */}
        <section className="relative min-h-0 landscape:order-2">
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
            <RadarMap position={position} cameras={cameras} follow={follow} highlightId={upcoming?.camera.id ?? null} onUserPan={() => setFollow(false)} />
          )}

          {/* Alternar mapas */}
          <div className="absolute left-3 top-3 z-[1000] flex rounded-xl border border-border bg-background/90 p-1 backdrop-blur">
            <button
              type="button"
              onClick={() => setView("waze")}
              className={`flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium ${view === "waze" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              <MapPinned className="size-4" /> Waze ao vivo
            </button>
            <button
              type="button"
              onClick={() => setView("radares")}
              className={`flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-medium ${view === "radares" ? "bg-primary text-primary-foreground" : "text-muted-foreground"}`}
            >
              <Radar className="size-4" /> Radares
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              if (view === "waze") {
                if (gps) setWazeCenter({ lat: gps.lat, lon: gps.lon });
              } else {
                setFollow(true);
              }
            }}
            className="absolute right-3 top-3 z-[1000] flex size-12 items-center justify-center rounded-xl border border-border bg-background/90 backdrop-blur"
            aria-label="Centralizar na minha posição"
          >
            <LocateFixed className={`size-5 ${view === "radares" && follow ? "text-primary" : ""}`} />
          </button>

          {flash && (
            <div className="absolute inset-x-3 bottom-3 z-[1000] flex items-center gap-3 rounded-2xl border border-warning/50 bg-warning/15 p-4 text-warning backdrop-blur">
              <Radar className="size-6 shrink-0" />
              <span className="text-lg font-semibold">{flash}</span>
            </div>
          )}
        </section>

        {/* Painel lateral / inferior */}
        <aside className="flex min-h-0 flex-col gap-3 overflow-y-auto [&>*]:shrink-0 border-t border-border bg-surface p-3 landscape:order-1 landscape:border-r landscape:border-t-0">
          {/* Velocímetro + radar */}
          <div className="grid grid-cols-2 gap-3">
            <div className={`rounded-2xl border p-3 transition-colors ${speeding ? "border-danger bg-danger/20" : "border-border bg-card"}`}>
              <p className="text-xs text-muted-foreground">Velocidade</p>
              <p className={`text-5xl font-bold tabular-nums leading-tight ${speeding ? "text-danger" : ""}`}>
                {speedKmh ?? "--"}
              </p>
              <p className="text-xs text-muted-foreground">km/h (GPS)</p>
            </div>
            <div className={`rounded-2xl border p-3 ${upcoming ? (upcoming.level === "ahead" ? "border-border bg-card" : "border-warning/60 bg-warning/10") : "border-border bg-card"}`}>
              <p className="flex items-center gap-1 text-xs text-muted-foreground"><Radar className="size-3.5" /> Próximo radar</p>
              {upcoming ? (
                <>
                  <p className="text-3xl font-bold tabular-nums leading-tight">{formatDistance(upcoming.distance)}</p>
                  <p className="mt-1 inline-flex items-center gap-2 text-sm">
                    <span className="flex size-9 items-center justify-center rounded-full border-[3px] border-primary bg-white text-sm font-bold text-black">
                      {upcoming.camera.maxspeed ?? "?"}
                    </span>
                    {upcoming.camera.maxspeed ? "km/h" : "limite não mapeado"}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-muted-foreground">
                  {camerasStatus === "loading" ? "Buscando radares…" : camerasStatus === "error" ? "Sem conexão com a base de radares" : "Nenhum à frente"}
                </p>
              )}
            </div>
          </div>

          {gpsError && <p className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{gpsError}</p>}

          {/* Som */}
          <button
            type="button"
            onClick={toggleSound}
            className={`flex h-12 items-center justify-center gap-2 rounded-xl border text-sm font-medium ${soundOn ? "border-success/50 bg-success/15 text-success" : "border-border bg-card text-muted-foreground"}`}
          >
            {soundOn ? <Volume2 className="size-5" /> : <VolumeX className="size-5" />}
            {soundOn ? "Alertas sonoros ligados" : "Toque para ligar os alertas sonoros"}
          </button>

          {/* Destino */}
          <form onSubmit={submitDestination} className="flex gap-2">
            <input
              value={destination}
              onChange={(e) => setDestination(e.target.value)}
              placeholder="Para onde vamos?"
              enterKeyHint="go"
              className="h-14 min-w-0 flex-1 rounded-xl border border-border bg-card px-4 text-base outline-none focus:border-primary"
              aria-label="Destino"
            />
            <button
              type="submit"
              className="flex h-14 items-center gap-2 rounded-xl bg-primary px-5 text-base font-semibold text-primary-foreground disabled:opacity-50"
              disabled={!destination.trim()}
            >
              <Navigation className="size-5" /> Navegar
            </button>
          </form>

          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => go(wazeLinkToFavorite("home"))} className="flex h-14 items-center justify-center gap-2 rounded-xl border border-border bg-card font-medium">
              <House className="size-5" /> Casa
            </button>
            <button type="button" onClick={() => go(wazeLinkToFavorite("work"))} className="flex h-14 items-center justify-center gap-2 rounded-xl border border-border bg-card font-medium">
              <Briefcase className="size-5" /> Trabalho
            </button>
          </div>

          {recents.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">Recentes</p>
              {recents.map((r) => (
                <div key={r} className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => go(wazeLinkFromQuery(r))}
                    className="flex h-11 min-w-0 flex-1 items-center gap-2 rounded-lg bg-card px-3 text-left text-sm"
                  >
                    <Navigation className="size-4 shrink-0 text-primary" />
                    <span className="truncate">{r}</span>
                  </button>
                  <button type="button" onClick={() => removeRecent(r)} className="flex size-11 items-center justify-center rounded-lg text-muted-foreground" aria-label={`Remover ${r}`}>
                    <X className="size-4" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Radares próximos */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">
                Radares fixos por perto {camerasStatus === "ok" && `· ${cameras.length} em 20 km`}
              </p>
              <button
                type="button"
                onClick={() => position && loadCameras(position)}
                disabled={!position || camerasStatus === "loading"}
                className="flex size-8 items-center justify-center rounded-lg text-muted-foreground disabled:opacity-40"
                aria-label="Atualizar radares"
              >
                <RefreshCw className={`size-4 ${camerasStatus === "loading" ? "animate-spin" : ""}`} />
              </button>
            </div>
            {nearby.map(({ camera, distance }) => (
              <div key={camera.id} className="flex items-center justify-between rounded-lg bg-card px-3 py-2 text-sm">
                <span className="flex items-center gap-2"><Radar className="size-4 text-primary" />{formatDistance(distance)}</span>
                <span className="text-muted-foreground">{camera.maxspeed ? `${camera.maxspeed} km/h` : "limite ?"}</span>
              </div>
            ))}
            {camerasStatus === "ok" && !nearby.length && <p className="text-sm text-muted-foreground">Nenhum radar mapeado nesta região.</p>}
          </div>

          <p className="pt-1 text-[11px] leading-snug text-muted-foreground">
            Radares fixos do OpenStreetMap: a base pode não ter todos e não inclui radar móvel. Respeite sempre a sinalização.
            O botão Navegar abre o app Waze; os alertas daqui funcionam com esta tela aberta.
          </p>
        </aside>
      </div>
    </div>
  );
}
