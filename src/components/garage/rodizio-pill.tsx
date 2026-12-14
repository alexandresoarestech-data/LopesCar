"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ShieldAlert } from "lucide-react";
import { findRodizioRule, formatCountdown, formatMinutes, getRodizioStatus } from "@/features/rodizio/domain/rodizio";
import { cn } from "@/lib/utils";
import { useNow } from "./use-now";

/** Aviso global no topo: aparece só no dia do rodízio do veículo ativo. */
export function RodizioPill({ plate, city, state }: { plate: string | null; city: string | null; state: string | null }) {
  const now = useNow();
  const rule = findRodizioRule(city, state);
  const status = rule && now ? getRodizioStatus(rule, plate, now) : null;
  const show = Boolean(status && (status.activeNow || (status.restrictedToday && status.next?.dayOffset === 0)));

  let text = "";
  if (status?.activeNow && status.activeWindow) text = `Rodízio agora · até ${formatMinutes(status.activeWindow.end)}`;
  else if (status?.next) text = `Rodízio hoje · ${formatMinutes(status.next.window.start)} (${formatCountdown(status.next.minutesUntil)})`;

  return (
    <AnimatePresence>
      {show && (
        <motion.div initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.8 }}>
          <Link
            href="/garagem"
            role="status"
            className={cn(
              "relative inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
              status?.activeNow ? "border-primary/60 bg-primary/15 text-foreground" : "border-warning/50 bg-warning/10 text-warning",
            )}
          >
            {status?.activeNow && (
              <motion.span
                aria-hidden
                className="absolute inset-0 rounded-full border border-primary"
                animate={{ scale: [1, 1.25], opacity: [0.7, 0] }}
                transition={{ duration: 1.6, repeat: Infinity }}
              />
            )}
            <ShieldAlert className={cn("size-3.5", status?.activeNow ? "text-primary" : "")} />
            <span className="max-sm:hidden">{text}</span>
            <span className="sm:hidden">Rodízio</span>
          </Link>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
