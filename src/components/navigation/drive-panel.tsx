"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Navigation } from "lucide-react";
import { wazeLiveMapEmbed } from "@/lib/integrations/waze";

const FALLBACK_CENTER = { latitude: -23.55052, longitude: -46.633308 }; // São Paulo

/**
 * Tela de navegação: só o mapa ao vivo do Waze em tela cheia (busca, rotas e
 * alertas são do próprio Waze), com um botão para voltar e outro para abrir o app.
 */
export function DrivePanel() {
  const [center, setCenter] = useState<{ latitude: number; longitude: number } | null>(null);

  // Centraliza o mapa onde você está (uma vez, ao abrir).
  useEffect(() => {
    if (!("geolocation" in navigator)) {
      const id = setTimeout(() => setCenter(FALLBACK_CENTER), 0);
      return () => clearTimeout(id);
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => setCenter({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => setCenter((current) => current ?? FALLBACK_CENTER),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60_000 },
    );
  }, []);

  const src = center ? wazeLiveMapEmbed(center, 16, { pin: false }) : null;

  return (
    <div className="fixed inset-0 z-50 bg-[#f6f5f0]">
      {src ? (
        <iframe key={src} src={src} title="Waze" className="size-full border-0" allow="geolocation" loading="eager" />
      ) : (
        <div className="flex size-full items-center justify-center text-sm text-neutral-500">Abrindo o Waze…</div>
      )}

      {/* Acima do rodapé do Waze, sem cobrir a busca nem os botões dele */}
      <div className="pointer-events-none absolute inset-x-0 bottom-14 flex items-center justify-between gap-3 px-4 pb-[env(safe-area-inset-bottom)]">
        <Link
          href="/dashboard"
          aria-label="Voltar ao painel"
          className="pointer-events-auto flex size-12 items-center justify-center rounded-full bg-neutral-900/90 text-white shadow-lg shadow-black/30"
        >
          <ArrowLeft className="size-5" />
        </Link>
        <a
          href="https://waze.com/ul"
          className="pointer-events-auto flex h-12 items-center gap-2 rounded-full bg-[#33ccff] px-5 font-semibold text-[#0b1f2a] shadow-lg shadow-black/30"
        >
          <Navigation className="size-5" />
          Abrir no app Waze
        </a>
      </div>
    </div>
  );
}
