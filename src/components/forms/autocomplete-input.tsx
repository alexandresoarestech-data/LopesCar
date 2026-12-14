"use client";

import { useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { matchesQuery, normalizeSearch } from "@/features/vehicles/domain/catalog";

export interface AutocompleteOption {
  value: string;
  label: string;
  hint?: string;
  keywords?: string;
}

interface AutocompleteInputProps {
  label: string;
  value: string;
  onChange: (text: string) => void;
  onSelect: (option: AutocompleteOption) => void;
  options: AutocompleteOption[];
  placeholder?: string;
  loading?: boolean;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  emptyText?: string;
  helper?: string;
  selectedValue?: string | null;
  maxResults?: number;
  className?: string;
}

/** Remove acentos caractere a caractere, preservando as posições do texto original. */
function fold(text: string): string {
  return [...text].map((ch) => ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().charAt(0) || ch).join("");
}

/** Destaca o primeiro termo digitado dentro do texto da opção. */
function Highlight({ text, query }: { text: string; query: string }) {
  const term = fold(query.trim().split(/\s+/)[0] ?? "");
  const index = term ? fold(text).indexOf(term) : -1;
  if (index < 0 || [...text].length !== text.length) return <>{text}</>;
  return (
    <>
      {text.slice(0, index)}
      <mark className="rounded-sm bg-primary/25 px-0.5 text-foreground">{text.slice(index, index + term.length)}</mark>
      {text.slice(index + term.length)}
    </>
  );
}

/**
 * Campo com sugestões enquanto digita (combobox ARIA). Aceita texto livre:
 * se o item não estiver na lista, o valor digitado é mantido.
 */
export function AutocompleteInput({
  label,
  value,
  onChange,
  onSelect,
  options,
  placeholder,
  loading = false,
  disabled = false,
  required = false,
  name,
  emptyText = "Nenhuma sugestão — você pode digitar livremente.",
  helper,
  selectedValue,
  maxResults = 60,
  className,
}: AutocompleteInputProps) {
  const id = useId();
  const listId = `${id}-list`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [typed, setTyped] = useState(false);

  const query = typed ? value : "";
  const filtered = useMemo(() => {
    const list = query ? options.filter((option) => matchesQuery(`${option.label} ${option.keywords ?? ""}`, query)) : options;
    if (!query) return list.slice(0, maxResults);
    // prioriza quem começa com o termo digitado
    const q = normalizeSearch(query);
    return [...list]
      .sort((a, b) => Number(!normalizeSearch(a.label).startsWith(q)) - Number(!normalizeSearch(b.label).startsWith(q)))
      .slice(0, maxResults);
  }, [options, query, maxResults]);

  function choose(option: AutocompleteOption) {
    onSelect(option);
    setTyped(false);
    setOpen(false);
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
      setActive((index) => Math.min(index + 1, filtered.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && open && filtered[active]) {
      event.preventDefault();
      choose(filtered[active]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  const showList = open && !disabled;

  return (
    <div className={cn("relative space-y-1 text-sm", className)}>
      <label htmlFor={id} className="flex items-center justify-between">
        <span>{label}</span>
        {loading && <Loader2 className="size-3.5 animate-spin text-muted-foreground" aria-label="Carregando sugestões" />}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
        <input
          ref={inputRef}
          id={id}
          name={name}
          value={value}
          disabled={disabled}
          required={required}
          placeholder={placeholder}
          autoComplete="off"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && filtered[active] ? `${id}-opt-${active}` : undefined}
          onChange={(event) => {
            onChange(event.target.value);
            setTyped(true);
            setActive(0);
            setOpen(true);
          }}
          onFocus={() => {
            setActive(0);
            setOpen(true);
          }}
          onBlur={() => setOpen(false)}
          onKeyDown={onKeyDown}
          className="h-9 w-full rounded-lg border border-input bg-input/30 pl-8 pr-8 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label={`Ver opções de ${label}`}
          onMouseDown={(event) => {
            event.preventDefault();
            setTyped(false);
            setOpen((value) => !value);
            inputRef.current?.focus();
          }}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:text-foreground"
        >
          <ChevronDown className={cn("size-4 transition-transform", showList && "rotate-180")} />
        </button>
      </div>
      {helper && <p className="text-xs text-muted-foreground">{helper}</p>}

      <AnimatePresence>
        {showList && (
          <motion.ul
            id={listId}
            role="listbox"
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: 0.14 }}
            className="absolute inset-x-0 top-full z-50 mt-1 max-h-64 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-2xl"
          >
            {loading && !options.length ? (
              <li className="flex items-center gap-2 px-3 py-2.5 text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Carregando…
              </li>
            ) : filtered.length === 0 ? (
              <li className="px-3 py-2.5 text-muted-foreground">{emptyText}</li>
            ) : (
              filtered.map((option, index) => {
                const isSelected = selectedValue === option.value;
                return (
                  <li
                    key={option.value}
                    id={`${id}-opt-${index}`}
                    role="option"
                    aria-selected={index === active}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      choose(option);
                    }}
                    onMouseEnter={() => setActive(index)}
                    className={cn(
                      "flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2",
                      index === active ? "bg-primary/15 text-foreground" : "text-foreground/90",
                    )}
                  >
                    <span className="min-w-0 truncate">
                      <Highlight text={option.label} query={query} />
                    </span>
                    <span className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
                      {option.hint}
                      {isSelected && <Check className="size-3.5 text-primary" />}
                    </span>
                  </li>
                );
              })
            )}
            {!query && options.length > maxResults && (
              <li className="px-3 py-2 text-xs text-muted-foreground">Digite para filtrar entre {options.length} opções…</li>
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
