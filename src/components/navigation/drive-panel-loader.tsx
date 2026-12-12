"use client";

import dynamic from "next/dynamic";

/** O modo direção só existe no navegador (GPS, áudio, tela ligada): sem SSR. */
export const DrivePanelLoader = dynamic(() => import("./drive-panel").then((m) => m.DrivePanel), {
  ssr: false,
  loading: () => (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background text-sm text-muted-foreground">
      Abrindo modo direção…
    </div>
  ),
});
