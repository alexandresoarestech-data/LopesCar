import { cn } from "@/lib/utils";
import { formatPlate } from "@/lib/utils/format";

/** Placa no padrão visual Mercosul (faixa azul "BRASIL"). */
export function PlateBadge({ plate, size = "md", className }: { plate: string | null; size?: "sm" | "md" | "lg"; className?: string }) {
  const dims = {
    sm: "w-[84px] text-[13px] [--band:9px]",
    md: "w-[112px] text-[17px] [--band:11px]",
    lg: "w-[156px] text-[24px] [--band:15px]",
  }[size];
  if (!plate) {
    return (
      <span className={cn("inline-flex items-center justify-center rounded-md border border-dashed border-border px-2 py-1 text-xs text-muted-foreground", className)}>
        Sem placa
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex flex-col overflow-hidden rounded-[5px] border-2 border-[#1c1c1c] bg-white text-center shadow-[0_2px_8px_rgba(0,0,0,.45)]",
        dims,
        className,
      )}
      aria-label={`Placa ${formatPlate(plate)}`}
    >
      <span className="flex h-[var(--band)] items-center justify-center bg-[#003399] text-[calc(var(--band)*0.62)] font-bold leading-none tracking-[0.2em] text-white">
        BRASIL
      </span>
      <span className="font-mono font-bold leading-[1.35] tracking-[0.08em] text-[#111]">{plate}</span>
    </span>
  );
}
