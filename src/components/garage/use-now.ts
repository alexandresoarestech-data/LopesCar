"use client";

import { useEffect, useState } from "react";

/**
 * Relógio do cliente, atualizado a cada `intervalMs`. Retorna null até montar,
 * evitando divergência de hidratação entre servidor e navegador.
 */
export function useNow(intervalMs = 30_000): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    const tick = () => setNow(new Date());
    tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
