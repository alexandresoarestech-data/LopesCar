"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { AnimatePresence, motion, MotionConfig } from "motion/react";
import { toast } from "sonner";
import { Check, Fuel, Gauge, Pencil, Plus, Sparkles, Wrench, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { SharkCarMark } from "@/components/brand/logo";
import { VehicleForm } from "@/components/vehicles/vehicle-form";
import { GeneratePlanButton } from "@/components/maintenance/generate-plan-button";
import { createDemoVehicleAction, setActiveVehicleAction } from "@/features/vehicles/actions";
import { updatePlateAction } from "@/features/vehicles/garage-actions";
import { EQUIPMENT_LABEL, FUEL_LABEL, TRANSMISSION_LABEL } from "@/config/labels";
import { formatKm } from "@/lib/utils/format";
import { cn } from "@/lib/utils";
import type { RegionInfo } from "@/repositories/vehicles";
import type { VehicleRow } from "@/types/db";
import { PlateBadge } from "./plate-badge";
import { CountUp } from "./count-up";
import { CoverUploader } from "./cover-uploader";
import { DeleteVehicleDialog } from "./delete-vehicle-dialog";
import { RodizioCard } from "./rodizio-card";
import { useNow } from "./use-now";

interface GarageViewProps {
  userId: string;
  vehicles: VehicleRow[];
  covers: Record<string, string>;
  activeId: string | null;
  region: RegionInfo | null;
}

const spring = { type: "spring", stiffness: 380, damping: 32 } as const;

export function GarageView({ userId, vehicles, covers, activeId, region }: GarageViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(activeId);
  const [previews, setPreviews] = useState<Record<string, string | null>>({});
  const [, startTransition] = useTransition();
  const selected = vehicles.find((vehicle) => vehicle.id === selectedId) ?? vehicles[0] ?? null;

  const coverOf = (vehicle: VehicleRow) => (vehicle.id in previews ? previews[vehicle.id] : covers[vehicle.id]) ?? null;

  function select(vehicle: VehicleRow) {
    if (vehicle.id === selected?.id) return;
    setSelectedId(vehicle.id);
    startTransition(async () => {
      const result = await setActiveVehicleAction(vehicle.id);
      if (result.ok) toast.success(`${vehicle.nickname} agora é o veículo ativo`);
      else toast.error(result.error);
    });
  }

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-6">
        <header className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label-caps">Garagem</p>
            <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">Minha garagem</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {vehicles.length === 0
                ? "Cadastre seu primeiro veículo para começar."
                : `${vehicles.length} ${vehicles.length === 1 ? "veículo" : "veículos"} · toque em um carro para selecioná-lo`}
            </p>
          </div>
          {vehicles.length > 0 && <AddVehicleSheet />}
        </header>

        {vehicles.length === 0 ? (
          <EmptyGarage />
        ) : (
          <>
            <motion.div
              className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 xl:grid-cols-3"
              initial="hidden"
              animate="show"
              variants={{ show: { transition: { staggerChildren: 0.07 } } }}
            >
              {vehicles.map((vehicle) => (
                <VehicleCard
                  key={vehicle.id}
                  vehicle={vehicle}
                  cover={coverOf(vehicle)}
                  selected={vehicle.id === selected?.id}
                  onSelect={() => select(vehicle)}
                />
              ))}
            </motion.div>

            <AnimatePresence mode="wait">
              {selected && (
                <motion.div
                  key={selected.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
                >
                  <VehicleSpotlight
                    userId={userId}
                    vehicle={selected}
                    cover={coverOf(selected)}
                    region={region}
                    onPreview={(url) => setPreviews((current) => ({ ...current, [selected.id]: url }))}
                    onDeleted={() => setSelectedId(null)}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )}
      </div>
    </MotionConfig>
  );
}

function VehicleCard({ vehicle, cover, selected, onSelect }: { vehicle: VehicleRow; cover: string | null; selected: boolean; onSelect: () => void }) {
  return (
    <motion.button
      type="button"
      onClick={onSelect}
      variants={{ hidden: { opacity: 0, y: 18, scale: 0.97 }, show: { opacity: 1, y: 0, scale: 1 } }}
      whileHover={{ y: -4 }}
      whileTap={{ scale: 0.97 }}
      transition={spring}
      aria-pressed={selected}
      className="group relative w-[78%] shrink-0 snap-start overflow-hidden rounded-2xl border border-border bg-card text-left outline-none focus-visible:ring-2 focus-visible:ring-primary sm:w-[46%] md:w-auto"
    >
      {selected && (
        <motion.span
          layoutId="garage-selected"
          transition={spring}
          className="pointer-events-none absolute inset-0 z-10 rounded-2xl ring-2 ring-primary shadow-[0_0_32px_-6px_rgba(229,9,20,.65)]"
        />
      )}
      <div className="relative aspect-[16/9] overflow-hidden">
        <CoverImage src={cover} alt={vehicle.nickname} className="transition-transform duration-500 group-hover:scale-105" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
        <div className="absolute left-3 top-3 flex gap-1.5">
          {selected && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[11px] font-semibold text-white"
            >
              <Check className="size-3" /> Ativo
            </motion.span>
          )}
          {vehicle.is_demo && <span className="rounded-full border border-warning/50 bg-black/50 px-2 py-0.5 text-[11px] text-warning backdrop-blur">Demonstração</span>}
        </div>
        <div className="absolute inset-x-3 bottom-3 flex items-end justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-semibold text-white">{vehicle.nickname}</p>
            <p className="truncate text-xs text-white/70">
              {vehicle.brand} {vehicle.model} {vehicle.model_year ?? ""}
            </p>
          </div>
          <PlateBadge plate={vehicle.plate} size="sm" />
        </div>
      </div>
      <div className="flex items-center justify-between px-3 py-2.5 text-sm">
        <span className="flex items-center gap-1.5 text-muted-foreground">
          <Gauge className="size-4" /> <span className="gauge-num text-foreground">{formatKm(vehicle.current_km)}</span>
        </span>
        <span className={cn("text-xs transition-colors", selected ? "text-primary" : "text-muted-foreground group-hover:text-foreground")}>
          {selected ? "Selecionado" : "Selecionar"}
        </span>
      </div>
    </motion.button>
  );
}

function CoverImage({ src, alt, className, large = false }: { src: string | null; alt: string; className?: string; large?: boolean }) {
  if (!src) {
    return (
      <div
        className={cn(
          "flex size-full justify-center bg-[radial-gradient(circle_at_30%_20%,#2a0a0d,#101012_60%)]",
          large ? "items-start pt-12 max-md:justify-end max-md:pr-6 md:items-center md:pt-0" : "items-center",
          className,
        )}
      >
        <SharkCarMark
          className={cn(
            "opacity-90 drop-shadow-[0_10px_20px_rgba(0,0,0,.6)]",
            large ? "animate-float size-28 md:mr-[8%] md:ml-auto md:size-52" : "size-24",
          )}
        />
      </div>
    );
  }
  // URL assinada e temporária do Storage privado: <img> simples evita cache do otimizador.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={cn("size-full object-cover", className)} />;
}

function VehicleSpotlight({
  userId,
  vehicle,
  cover,
  region,
  onPreview,
  onDeleted,
}: {
  userId: string;
  vehicle: VehicleRow;
  cover: string | null;
  region: RegionInfo | null;
  onPreview: (url: string | null) => void;
  onDeleted: () => void;
}) {
  const now = useNow(60_000);
  const lastUpdate = vehicle.last_odometer_at ? relativeDays(vehicle.last_odometer_at, now) : "Sem registro";
  const equipment = vehicle.optional_equipment ?? [];

  return (
    <section className="space-y-4" aria-label={`Detalhes de ${vehicle.nickname}`}>
      <div className="relative overflow-hidden rounded-3xl border border-border">
        <div className={cn("relative", cover ? "aspect-[16/10] sm:aspect-[21/9]" : "h-64 md:h-72")}>
          <AnimatePresence mode="popLayout">
            <motion.div key={cover ?? "none"} className="absolute inset-0" initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
              <CoverImage src={cover} alt={`Capa de ${vehicle.nickname}`} large />
            </motion.div>
          </AnimatePresence>
          <div className="absolute inset-0 bg-gradient-to-t from-black via-black/35 to-black/10" />
          <div className="absolute right-3 top-3 z-10 md:right-5 md:top-5">
            <CoverUploader userId={userId} vehicleId={vehicle.id} hasCover={Boolean(cover)} onPreview={onPreview} />
          </div>
          <div className="absolute inset-x-4 bottom-4 md:inset-x-6 md:bottom-6">
            <motion.p initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 }} className="label-caps text-white/70">
              {vehicle.brand} · {vehicle.model_year ?? "ano não informado"}
            </motion.p>
            <motion.h2 initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.14 }} className="text-2xl font-semibold tracking-tight text-white md:text-4xl">
              {vehicle.nickname}
            </motion.h2>
            <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="mt-0.5 text-sm text-white/75">
              {[vehicle.model, vehicle.version, vehicle.engine].filter(Boolean).join(" · ")}
            </motion.p>
            {!cover && <p className="mt-2 text-xs text-white/50">Dica: toque em “Adicionar capa” e coloque uma foto do seu carro.</p>}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat icon={<Gauge className="size-4" />} label="Quilometragem">
          <CountUp value={vehicle.current_km} suffix=" km" className="gauge-num text-xl" />
        </Stat>
        <Stat icon={<Sparkles className="size-4" />} label="Última atualização">
          <span className="text-base">{lastUpdate}</span>
        </Stat>
        <Stat icon={<Fuel className="size-4" />} label="Combustível">
          <span className="text-base">{vehicle.fuel_type ? FUEL_LABEL[vehicle.fuel_type] ?? vehicle.fuel_type : "Não informado"}</span>
        </Stat>
        <Stat icon={<Wrench className="size-4" />} label="Câmbio">
          <span className="text-base">{vehicle.transmission ? TRANSMISSION_LABEL[vehicle.transmission] ?? vehicle.transmission : "Não informado"}</span>
        </Stat>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <RodizioCard vehicleId={vehicle.id} plate={vehicle.plate} region={region} />

        <div className="space-y-4">
          <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
            <p className="label-caps">Placa</p>
            <PlateEditor vehicleId={vehicle.id} plate={vehicle.plate} />
            {equipment.length > 0 && (
              <div className="mt-4">
                <p className="label-caps">Equipamentos</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {equipment.map((item) => (
                    <span key={item} className="rounded-full border border-border bg-surface px-2.5 py-1 text-xs">
                      {EQUIPMENT_LABEL[item] ?? item}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card p-4 md:p-5">
            <p className="label-caps">Ações rápidas</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <QuickLink href="/quilometragem" icon={<Gauge className="size-5" />} label="Registrar KM" />
              <QuickLink href="/abastecimentos" icon={<Fuel className="size-5" />} label="Abastecer" />
              <QuickLink href="/manutencao" icon={<Wrench className="size-5" />} label="Manutenção" />
            </div>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <GeneratePlanButton vehicleId={vehicle.id} />
              <DeleteVehicleDialog vehicleId={vehicle.id} nickname={vehicle.nickname} onDeleted={onDeleted} />
            </div>
          </section>
        </div>
      </div>

      {vehicle.is_demo && vehicle.notes && (
        <p className="rounded-xl border border-warning/30 bg-warning/5 p-3 text-xs text-muted-foreground">{vehicle.notes}</p>
      )}
    </section>
  );
}

function Stat({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-border bg-card p-3.5"
    >
      <p className="flex items-center gap-1.5 text-muted-foreground">
        {icon}
        <span className="label-caps">{label}</span>
      </p>
      <div className="mt-1.5 truncate">{children}</div>
    </motion.div>
  );
}

function QuickLink({ href, icon, label }: { href: string; icon: React.ReactNode; label: string }) {
  return (
    <motion.div whileHover={{ y: -3 }} whileTap={{ scale: 0.95 }} transition={spring}>
      <Link
        href={href}
        className="flex flex-col items-center gap-1.5 rounded-xl border border-border bg-surface px-2 py-3 text-center text-xs transition-colors hover:border-primary/50 hover:text-primary"
      >
        <span className="text-primary">{icon}</span>
        {label}
      </Link>
    </motion.div>
  );
}

function PlateEditor({ vehicleId, plate }: { vehicleId: string; plate: string | null }) {
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(plate ?? "");
  const [pending, startTransition] = useTransition();

  function save(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updatePlateAction(vehicleId, value);
      if (result.ok) {
        toast.success(result.message);
        setEditing(false);
      } else toast.error(result.error);
    });
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {editing ? (
        <motion.form key="edit" onSubmit={save} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-2 flex gap-2">
          <Input
            autoFocus
            value={value}
            onChange={(e) => setValue(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7))}
            placeholder="ABC1D23"
            aria-label="Placa"
            className="font-mono uppercase tracking-widest"
          />
          <Button type="submit" size="icon" disabled={pending || (value.length > 0 && value.length !== 7)} aria-label="Salvar placa">
            <Check />
          </Button>
          <Button type="button" size="icon" variant="ghost" onClick={() => { setEditing(false); setValue(plate ?? ""); }} aria-label="Cancelar">
            <X />
          </Button>
        </motion.form>
      ) : (
        <motion.div key="view" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="mt-2 flex items-center justify-between gap-3">
          <PlateBadge plate={plate} size="lg" />
          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(true)}>
            <Pencil /> {plate ? "Editar" : "Adicionar"}
          </Button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function AddVehicleSheet({ label = "Adicionar veículo", variant = "default" }: { label?: string; variant?: "default" | "outline" }) {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant={variant} size="lg" />}>
        <Plus /> {label}
      </SheetTrigger>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Novo veículo</SheetTitle>
          <SheetDescription>Preencha o que souber — os dados técnicos podem ser completados depois.</SheetDescription>
        </SheetHeader>
        <div className="px-4 pb-6">
          <VehicleForm onDone={() => setOpen(false)} />
        </div>
      </SheetContent>
    </Sheet>
  );
}

function EmptyGarage() {
  const [pending, startTransition] = useTransition();
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="relative overflow-hidden rounded-3xl border border-border bg-[radial-gradient(circle_at_50%_0%,rgba(229,9,20,.18),transparent_60%)] px-6 py-14 text-center"
    >
      <motion.div
        initial={{ x: -160, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: "spring", stiffness: 120, damping: 14, delay: 0.1 }}
        className="mx-auto w-fit"
      >
        <motion.div animate={{ y: [0, -5, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}>
          <SharkCarMark className="size-32 drop-shadow-[0_16px_24px_rgba(0,0,0,.6)]" />
        </motion.div>
      </motion.div>
      <h2 className="mt-4 text-xl font-semibold">Sua garagem está vazia</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        Cadastre seu carro para acompanhar quilometragem, manutenção, rodízio e custos — ou explore com um veículo de demonstração.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <AddVehicleSheet label="Cadastrar meu carro" />
        <Button
          variant="outline"
          size="lg"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await createDemoVehicleAction();
              if (result.ok) toast.success(result.message);
              else toast.error(result.error);
            })
          }
        >
          <Sparkles /> {pending ? "Criando…" : "Ver demonstração"}
        </Button>
      </div>
    </motion.div>
  );
}

function relativeDays(iso: string, now: Date | null): string {
  if (!now) return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const days = Math.floor((now.getTime() - new Date(iso).getTime()) / 86_400_000);
  if (days <= 0) return "Hoje";
  if (days === 1) return "Ontem";
  if (days < 30) return `Há ${days} dias`;
  return new Date(iso).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
}
