"use client";

import { useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { AlertTriangle, CalendarCheck, CheckCircle2, Clock, ExternalLink, MapPin, PartyPopper, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { formatCep } from "@/lib/validation/cep";
import { setRegionAction, updatePlateAction } from "@/features/vehicles/garage-actions";
import {
  findRodizioRule,
  formatCountdown,
  formatMinutes,
  getRodizioStatus,
  plateFinalDigit,
  WEEKDAY_LABEL,
  WEEKDAY_SHORT,
  weekdayInBrazil,
  type RodizioRule,
  type RodizioStatus,
  type Weekday,
} from "@/features/rodizio/domain/rodizio";
import type { RegionInfo } from "@/repositories/vehicles";
import { useNow } from "./use-now";

export function RodizioCard({ vehicleId, plate, region }: { vehicleId: string; plate: string | null; region: RegionInfo | null }) {
  const now = useNow();
  const rule = region ? findRodizioRule(region.city, region.state) : null;
  const status = rule && now ? getRodizioStatus(rule, plate, now) : null;
  const tone = status?.activeNow ? "danger" : status?.restrictedToday ? "warning" : "neutral";

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-card p-4 transition-colors md:p-5",
        tone === "danger" ? "border-primary/60" : tone === "warning" ? "border-warning/50" : "border-border",
      )}
      aria-labelledby="rodizio-title"
    >
      {tone === "danger" && (
        <motion.div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(229,9,20,.28),transparent_60%)]"
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
        />
      )}
      <div className="relative flex items-start justify-between gap-3">
        <div>
          <p className="label-caps">Rodízio municipal</p>
          <h3 id="rodizio-title" className="mt-1 text-lg font-semibold">
            {plate ? <>Final de placa <span className="gauge-num text-primary">{plateFinalDigit(plate) ?? "?"}</span></> : "Verifique seu rodízio"}
          </h3>
        </div>
        <RegionChip region={region} />
      </div>

      <div className="relative mt-4 space-y-4">
        {!plate ? (
          <PlatePrompt vehicleId={vehicleId} />
        ) : !region ? (
          <RegionForm />
        ) : !rule ? (
          <div className="flex gap-3 rounded-xl border border-border bg-surface p-3 text-sm">
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" />
            <p>
              Não há rodízio municipal cadastrado para <b>{region.city}/{region.state}</b>. Hoje o Garage Control monitora o rodízio da
              cidade de São Paulo. Se sua cidade adotar restrição, confira com o órgão de trânsito local.
            </p>
          </div>
        ) : !now ? (
          <div className="h-28 animate-pulse rounded-xl bg-muted" />
        ) : status ? (
          <RuleView rule={rule} status={status} now={now} />
        ) : (
          <p className="text-sm text-muted-foreground">Placa inválida para verificação de rodízio.</p>
        )}
      </div>
    </section>
  );
}

function StatusBanner({ status, rule }: { status: RodizioStatus; rule: RodizioRule }) {
  const windows = rule.windows.map((w) => `${formatMinutes(w.start)}–${formatMinutes(w.end)}`).join(" e ");
  let icon = <CalendarCheck className="size-5" />;
  let title = "";
  let detail = "";
  let cls = "border-border bg-surface";

  if (status.activeNow && status.activeWindow) {
    icon = <ShieldAlert className="size-5" />;
    title = "Rodízio em vigor agora";
    detail = `Evite circular no ${rule.area} até ${formatMinutes(status.activeWindow.end)}.`;
    cls = "border-primary/60 bg-primary/15 text-foreground";
  } else if (status.restrictedToday && status.next?.dayOffset === 0) {
    icon = <AlertTriangle className="size-5" />;
    title = `Hoje é o seu dia de rodízio`;
    detail = `Próxima restrição às ${formatMinutes(status.next.window.start)} (${formatCountdown(status.next.minutesUntil)}).`;
    cls = "border-warning/50 bg-warning/10";
  } else if (status.holidayToday) {
    icon = <PartyPopper className="size-5" />;
    title = "Hoje é feriado: sem rodízio";
    detail = "Aproveite — a restrição não vale em feriados.";
    cls = "border-success/40 bg-success/10";
  } else {
    icon = <CheckCircle2 className="size-5" />;
    title = status.restrictedToday ? "Rodízio de hoje encerrado" : "Livre para circular hoje";
    detail = `Seu rodízio: ${WEEKDAY_LABEL[status.weekday].toLowerCase()}, ${windows}.`;
    cls = "border-success/40 bg-success/10";
  }

  return (
    <motion.div
      key={title}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className={cn("flex items-start gap-3 rounded-xl border p-3", cls)}
      role={status.activeNow ? "alert" : "status"}
    >
      <span className={cn("mt-0.5", status.activeNow ? "text-primary" : status.restrictedToday ? "text-warning" : "text-success")}>
        {status.activeNow ? (
          <motion.span className="block" animate={{ scale: [1, 1.18, 1] }} transition={{ duration: 1.2, repeat: Infinity }}>
            {icon}
          </motion.span>
        ) : (
          icon
        )}
      </span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-sm text-muted-foreground">{detail}</p>
      </div>
    </motion.div>
  );
}

function RuleView({ rule, status, now }: { rule: RodizioRule; status: RodizioStatus; now: Date }) {
  const today = weekdayInBrazil(now);
  return (
    <>
      <StatusBanner status={status} rule={rule} />

      <div className="grid grid-cols-5 gap-1.5" aria-label="Calendário do rodízio">
        {([1, 2, 3, 4, 5] as Weekday[]).map((day, index) => {
          const mine = day === status.weekday;
          const isToday = day === today;
          return (
            <motion.div
              key={day}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.06 }}
              className={cn(
                "relative flex flex-col items-center rounded-xl border px-1 py-2 text-center",
                mine ? "border-primary bg-primary/15" : "border-border bg-surface",
              )}
            >
              {mine && (
                <motion.span
                  layoutId="rodizio-mine"
                  className="absolute -top-2 rounded-full bg-primary px-1.5 text-[9px] font-semibold uppercase tracking-wider text-white"
                >
                  você
                </motion.span>
              )}
              <span className={cn("text-[11px] uppercase tracking-wider", isToday ? "font-semibold text-foreground" : "text-muted-foreground")}>
                {WEEKDAY_SHORT[day]}
                {isToday && <span className="ml-0.5 inline-block size-1.5 rounded-full bg-primary align-middle" />}
              </span>
              <span className={cn("gauge-num mt-1 text-base", mine ? "text-primary" : "text-foreground/80")}>
                {rule.digitsByWeekday[day].join(" · ")}
              </span>
            </motion.div>
          );
        })}
      </div>

      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <Info icon={<Clock className="size-4" />} label="Horários" value={rule.windows.map((w) => `${formatMinutes(w.start)}–${formatMinutes(w.end)}`).join(" e ")} />
        <Info
          icon={<CalendarCheck className="size-4" />}
          label="Próximo rodízio"
          value={
            status.next
              ? `${status.next.dayOffset === 0 ? "Hoje" : new Date(`${status.next.date}T12:00:00-03:00`).toLocaleDateString("pt-BR", { weekday: "short", day: "2-digit", month: "2-digit" })} às ${formatMinutes(status.next.window.start)} · ${formatCountdown(status.next.minutesUntil)}`
              : "—"
          }
        />
        <Info icon={<MapPin className="size-4" />} label="Área" value={rule.area} />
        <Info icon={<AlertTriangle className="size-4" />} label="Penalidade" value={rule.penalty} />
      </div>

      <div className="space-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
        {rule.notes.map((note) => (
          <p key={note}>{note}</p>
        ))}
        <a href={rule.source.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-foreground/80 underline-offset-4 hover:underline">
          Fonte: {rule.source.name} <ExternalLink className="size-3" />
        </a>
      </div>
    </>
  );
}

function Info({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex gap-2 rounded-xl border border-border bg-surface p-2.5">
      <span className="mt-0.5 text-muted-foreground">{icon}</span>
      <div className="min-w-0">
        <p className="label-caps">{label}</p>
        <p className="mt-0.5 text-sm">{value}</p>
      </div>
    </div>
  );
}

function RegionChip({ region }: { region: RegionInfo | null }) {
  const [open, setOpen] = useState(false);
  if (!region) return null;
  return (
    <div className="relative text-right">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded-full border border-border bg-surface px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
        aria-expanded={open}
      >
        <MapPin className="size-3" /> {region.city}/{region.state}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            className="absolute right-0 z-20 mt-2 w-64 rounded-xl border border-border bg-popover p-3 text-left shadow-xl"
          >
            <p className="mb-2 text-xs text-muted-foreground">Região atual: CEP {formatCep(region.cep)}</p>
            <RegionForm compact onDone={() => setOpen(false)} />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function RegionForm({ compact = false, onDone }: { compact?: boolean; onDone?: () => void }) {
  const [cep, setCep] = useState("");
  const [pending, startTransition] = useTransition();
  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await setRegionAction(cep);
      if (result.ok) {
        toast.success(result.message);
        onDone?.();
      } else toast.error(result.error);
    });
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      {!compact && (
        <p className="text-sm text-muted-foreground">
          Informe o CEP da região onde o carro circula. Consultamos a cidade pelo ViaCEP e verificamos se há rodízio.
        </p>
      )}
      <div className="flex gap-2">
        <Input
          value={cep}
          onChange={(e) => setCep(formatCep(e.target.value))}
          inputMode="numeric"
          placeholder="00000-000"
          maxLength={9}
          aria-label="CEP"
          required
        />
        <Button type="submit" disabled={pending}>
          {pending ? "Buscando…" : "Verificar"}
        </Button>
      </div>
    </form>
  );
}

export function PlatePrompt({ vehicleId }: { vehicleId: string }) {
  const [plate, setPlate] = useState("");
  const [pending, startTransition] = useTransition();
  function submit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updatePlateAction(vehicleId, plate);
      if (result.ok) toast.success(result.message);
      else toast.error(result.error);
    });
  }
  return (
    <form onSubmit={submit} className="space-y-2">
      <p className="text-sm text-muted-foreground">Adicione a placa para saber o dia e o horário do seu rodízio.</p>
      <div className="flex gap-2">
        <Input
          value={plate}
          onChange={(e) => setPlate(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7))}
          placeholder="ABC1D23"
          aria-label="Placa"
          className="font-mono uppercase tracking-widest"
          required
        />
        <Button type="submit" disabled={pending || plate.length !== 7}>
          {pending ? "Salvando…" : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
