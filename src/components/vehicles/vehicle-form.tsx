"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { AnimatePresence, motion } from "motion/react";
import { toast } from "sonner";
import { Info, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AutocompleteInput, type AutocompleteOption } from "@/components/forms/autocomplete-input";
import { createDemoVehicleAction, createVehicleAction } from "@/features/vehicles/actions";
import {
  brandDisplayName,
  brandKeywords,
  engineFromName,
  groupModels,
  modelBase,
  parseYearItem,
  transmissionFromName,
  versionFromName,
  versionKeywords,
  type CatalogItem,
  type FuelType,
  type Transmission,
} from "@/features/vehicles/domain/catalog";
import { cn } from "@/lib/utils";

// --- acesso ao catálogo (rota própria com cache de CDN) ---------------------------
const memo = new Map<string, Promise<unknown>>();
function fetchCatalog<T>(query: string): Promise<T> {
  if (!memo.has(query)) {
    const request = fetch(`/api/vehicle-catalog${query}`).then(async (res) => {
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Catálogo indisponível");
      return res.json();
    });
    request.catch(() => memo.delete(query));
    memo.set(query, request);
  }
  return memo.get(query) as Promise<T>;
}

function useCatalogList(query: string | null) {
  const [state, setState] = useState<{ query: string | null; data: CatalogItem[]; error: string | null }>({ query: null, data: [], error: null });
  useEffect(() => {
    if (query === null) return;
    let alive = true;
    fetchCatalog<CatalogItem[]>(query)
      .then((data) => alive && setState({ query, data, error: null }))
      .catch((error: Error) => alive && setState({ query, data: [], error: error.message }));
    return () => {
      alive = false;
    };
  }, [query]);
  const current = state.query === query;
  return { data: current ? state.data : [], error: current ? state.error : null, loading: query !== null && !current };
}

const FUEL_OPTIONS: [FuelType | "", string][] = [
  ["", "Não informado"],
  ["flex", "Flex"],
  ["gasoline", "Gasolina"],
  ["ethanol", "Etanol"],
  ["diesel", "Diesel"],
  ["hybrid", "Híbrido"],
  ["electric", "Elétrico"],
  ["cng", "GNV"],
  ["other", "Outro"],
];
const TRANSMISSION_OPTIONS: [Transmission | "", string][] = [
  ["", "Não informado"],
  ["manual", "Manual"],
  ["automatic", "Automático"],
  ["cvt", "CVT"],
  ["automated_manual", "Automatizado"],
  ["dct", "Dupla embreagem"],
  ["other", "Outro"],
];

type AutoField = "engine" | "transmission" | "fuel" | "modelYear" | "manufactureYear";

const selectClass = "h-9 w-full rounded-lg border border-input bg-input/30 px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function AutoTag({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <motion.span
      initial={{ opacity: 0, scale: 0.8 }}
      animate={{ opacity: 1, scale: 1 }}
      className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-primary/15 px-1.5 text-[10px] text-primary"
    >
      <Sparkles className="size-2.5" /> FIPE
    </motion.span>
  );
}

export function VehicleForm({ onDone }: { onDone?: () => void } = {}) {
  const [pending, startTransition] = useTransition();

  const [brand, setBrand] = useState({ text: "", code: null as string | null });
  const [model, setModel] = useState("");
  const [version, setVersion] = useState({ text: "", code: null as string | null, fipeName: "" });
  const [yearCode, setYearCode] = useState<string | null>(null);
  const [modelYear, setModelYear] = useState("");
  const [manufactureYear, setManufactureYear] = useState("");
  const [engine, setEngine] = useState("");
  const [fuel, setFuel] = useState<FuelType | "">("");
  const [transmission, setTransmission] = useState<Transmission | "">("");
  const [plate, setPlate] = useState("");
  const [nickname, setNickname] = useState("");
  const [fipeCode, setFipeCode] = useState<string | null>(null);
  const [auto, setAuto] = useState<Set<AutoField>>(new Set());

  const brands = useCatalogList("");
  const models = useCatalogList(brand.code ? `?brand=${brand.code}` : null);
  const years = useCatalogList(brand.code && version.code ? `?brand=${brand.code}&model=${version.code}` : null);

  const brandOptions: AutocompleteOption[] = useMemo(
    () =>
      brands.data
        .map((item) => ({ value: item.code, label: brandDisplayName(item.name), keywords: `${brandKeywords(item.name)} ${item.name}` }))
        .sort((a, b) => a.label.localeCompare(b.label, "pt-BR")),
    [brands.data],
  );

  const modelOptions: AutocompleteOption[] = useMemo(
    () => groupModels(models.data).map((group) => ({ value: group.base, label: group.base, hint: `${group.count} ${group.count === 1 ? "versão" : "versões"}` })),
    [models.data],
  );

  const versionOptions: AutocompleteOption[] = useMemo(() => {
    const ofModel = models.data.filter((item) => modelBase(item.name).toLowerCase() === model.trim().toLowerCase());
    const list = ofModel.length ? ofModel : models.data;
    return list.map((item) => ({ value: item.code, label: ofModel.length ? versionFromName(item.name) : item.name, keywords: `${item.name} ${versionKeywords(item.name)}` }));
  }, [models.data, model]);

  const yearItems = useMemo(() => years.data.map((item) => ({ code: item.code, ...parseYearItem(item) })), [years.data]);

  const markAuto = (fields: AutoField[], on = true) =>
    setAuto((current) => {
      const next = new Set(current);
      fields.forEach((field) => (on ? next.add(field) : next.delete(field)));
      return next;
    });

  function resetVersion() {
    setVersion({ text: "", code: null, fipeName: "" });
    setYearCode(null);
    setFipeCode(null);
  }

  function selectBrand(option: AutocompleteOption) {
    setBrand({ text: option.label, code: option.value });
    setModel("");
    resetVersion();
  }

  function selectModel(option: AutocompleteOption) {
    setModel(option.value);
    resetVersion();
  }

  function selectVersion(option: AutocompleteOption) {
    const item = models.data.find((m) => m.code === option.value);
    if (!item) return;
    const base = modelBase(item.name);
    if (!model) setModel(base);
    setVersion({ text: versionFromName(item.name, base), code: item.code, fipeName: item.name });
    setYearCode(null);
    setFipeCode(null);
    const inferredEngine = engineFromName(item.name);
    if (inferredEngine && (!engine || auto.has("engine"))) {
      setEngine(inferredEngine);
      markAuto(["engine"]);
    }
    const inferredTransmission = transmissionFromName(item.name);
    if (inferredTransmission && (!transmission || auto.has("transmission"))) {
      setTransmission(inferredTransmission);
      markAuto(["transmission"]);
    }
  }

  function selectYear(item: (typeof yearItems)[number]) {
    setYearCode(item.code);
    if (item.modelYear) {
      setModelYear(String(item.modelYear));
      if (!manufactureYear || auto.has("manufactureYear")) {
        setManufactureYear(String(item.modelYear));
        markAuto(["manufactureYear"]);
      }
      markAuto(["modelYear"]);
    }
    if (item.fuel && (!fuel || auto.has("fuel"))) {
      setFuel(item.fuel);
      markAuto(["fuel"]);
    }
    if (brand.code && version.code) {
      fetchCatalog<{ fipeCode: string | null }>(`?brand=${brand.code}&model=${version.code}&year=${item.code}`)
        .then((detail) => setFipeCode(detail.fipeCode))
        .catch(() => setFipeCode(null));
    }
  }

  const effectiveNickname = nickname.trim() || model.trim();
  const catalogUnavailable = brands.error;

  function submit(formData: FormData) {
    startTransition(async () => {
      const result = await createVehicleAction(formData);
      if (result.ok) {
        toast.success(result.message);
        onDone?.();
      } else toast.error(result.error);
    });
  }

  function demo() {
    startTransition(async () => {
      const result = await createDemoVehicleAction();
      if (result.ok) {
        toast.success(result.message);
        onDone?.();
      } else toast.error(result.error);
    });
  }

  return (
    <div className="space-y-5">
      <form action={submit} className="grid gap-3 sm:grid-cols-2">
        <input type="hidden" name="nickname" value={effectiveNickname} />
        <input type="hidden" name="fipeCode" value={fipeCode ?? ""} />
        <input type="hidden" name="catalogProvider" value={version.code ? "fipe-parallelum" : ""} />
        <input type="hidden" name="catalogReference" value={version.code ? [brand.code, version.code, yearCode].filter(Boolean).join("/") : ""} />

        {catalogUnavailable && (
          <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-2.5 text-xs text-warning sm:col-span-2">
            <Info className="mt-0.5 size-3.5 shrink-0" /> Catálogo FIPE indisponível agora ({catalogUnavailable}). Preencha manualmente.
          </p>
        )}

        <AutocompleteInput
          className="sm:col-span-2"
          label="Marca"
          name="brand"
          required
          value={brand.text}
          selectedValue={brand.code}
          placeholder="Digite: Volkswagen, Fiat, Chevrolet…"
          options={brandOptions}
          loading={brands.loading}
          onChange={(text) => {
            setBrand({ text, code: null });
            setModel("");
            resetVersion();
          }}
          onSelect={selectBrand}
        />

        <AutocompleteInput
          label="Modelo"
          name="model"
          required
          value={model}
          selectedValue={model}
          placeholder={brand.code ? "Digite: T-Cross, Onix…" : "Escolha a marca primeiro"}
          options={modelOptions}
          loading={models.loading}
          emptyText={brand.code ? "Nenhum modelo encontrado — você pode digitar livremente." : "Escolha uma marca da lista para ver os modelos."}
          onChange={(text) => {
            setModel(text);
            resetVersion();
          }}
          onSelect={selectModel}
        />

        <AutocompleteInput
          label="Versão"
          name="version"
          value={version.text}
          selectedValue={version.code}
          placeholder={model ? "Ex.: Highline 250 TSI" : "Opcional"}
          options={brand.code ? versionOptions : []}
          loading={models.loading}
          emptyText={brand.code ? "Nenhuma versão encontrada — digite livremente." : "Escolha marca e modelo para ver as versões."}
          onChange={(text) => {
            setVersion({ text, code: null, fipeName: "" });
            setYearCode(null);
            setFipeCode(null);
          }}
          onSelect={selectVersion}
        />

        <AnimatePresence>
          {version.code && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="overflow-hidden sm:col-span-2"
            >
              <p className="mb-1.5 text-sm">Ano / combustível</p>
              {years.loading ? (
                <div className="flex gap-2">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-8 w-20 animate-pulse rounded-full bg-muted" />
                  ))}
                </div>
              ) : years.error ? (
                <p className="text-xs text-muted-foreground">Não foi possível carregar os anos ({years.error}). Preencha abaixo.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {yearItems.map((item, index) => (
                    <motion.button
                      key={item.code}
                      type="button"
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: index * 0.03 }}
                      whileTap={{ scale: 0.94 }}
                      onClick={() => selectYear(item)}
                      aria-pressed={yearCode === item.code}
                      className={cn(
                        "rounded-full border px-3 py-1.5 text-xs transition-colors",
                        yearCode === item.code ? "border-primary bg-primary text-white" : "border-border bg-surface hover:border-primary/60",
                      )}
                    >
                      {item.label}
                    </motion.button>
                  ))}
                </div>
              )}
              {fipeCode && (
                <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="mt-2 text-xs text-muted-foreground">
                  Código FIPE <span className="gauge-num text-foreground">{fipeCode}</span>
                </motion.p>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <label className="space-y-1 text-sm">
          <span>Ano fabricação<AutoTag show={auto.has("manufactureYear")} /></span>
          <Input name="manufactureYear" type="number" inputMode="numeric" min={1900} max={2100} value={manufactureYear} onChange={(e) => { setManufactureYear(e.target.value); markAuto(["manufactureYear"], false); }} />
        </label>
        <label className="space-y-1 text-sm">
          <span>Ano modelo<AutoTag show={auto.has("modelYear")} /></span>
          <Input name="modelYear" type="number" inputMode="numeric" min={1900} max={2100} value={modelYear} onChange={(e) => { setModelYear(e.target.value); markAuto(["modelYear"], false); }} />
        </label>
        <label className="space-y-1 text-sm">
          <span>Motor<AutoTag show={auto.has("engine")} /></span>
          <Input name="engine" placeholder="Opcional" value={engine} onChange={(e) => { setEngine(e.target.value); markAuto(["engine"], false); }} />
        </label>
        <label className="space-y-1 text-sm">
          <span>Combustível<AutoTag show={auto.has("fuel")} /></span>
          <select name="fuelType" className={selectClass} value={fuel} onChange={(e) => { setFuel(e.target.value as FuelType | ""); markAuto(["fuel"], false); }}>
            {FUEL_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Câmbio<AutoTag show={auto.has("transmission")} /></span>
          <select name="transmission" className={selectClass} value={transmission} onChange={(e) => { setTransmission(e.target.value as Transmission | ""); markAuto(["transmission"], false); }}>
            {TRANSMISSION_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="space-y-1 text-sm">
          <span>Placa</span>
          <Input
            name="plate"
            placeholder="ABC1D23"
            value={plate}
            onChange={(e) => setPlate(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 7))}
            className="font-mono uppercase tracking-widest"
          />
        </label>
        <label className="space-y-1 text-sm sm:col-span-2">
          <span>Apelido</span>
          <Input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder={model ? `${model} (padrão)` : "Ex.: Meu carro"} maxLength={60} />
        </label>

        {auto.size > 0 && (
          <p className="flex items-start gap-1.5 text-xs text-muted-foreground sm:col-span-2">
            <Sparkles className="mt-0.5 size-3 shrink-0 text-primary" />
            Campos marcados com FIPE foram preenchidos pelo catálogo (provedor terceiro). Confira com o documento do veículo.
          </p>
        )}

        <Button type="submit" size="lg" className="sm:col-span-2" disabled={pending || !brand.text.trim() || !model.trim() || effectiveNickname.length < 2}>
          {pending ? "Salvando…" : "Cadastrar veículo"}
        </Button>
      </form>
      <div className="border-t border-border pt-4">
        <Button type="button" variant="outline" className="w-full" onClick={demo} disabled={pending}>
          <Sparkles /> Criar veículo de demonstração
        </Button>
      </div>
    </div>
  );
}
