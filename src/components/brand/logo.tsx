"use client";

import { useId } from "react";
import { cn } from "@/lib/utils";
import { sharkCarSvg } from "./shark-car-art";

/** Marca do app: carro-tubarão no estilo emoji. */
export function SharkCarMark({ className, title = "Garage Control" }: { className?: string; title?: string }) {
  const prefix = `gc${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <span
      role="img"
      aria-label={title}
      className={cn("inline-block size-9 shrink-0 [&>svg]:size-full", className)}
      dangerouslySetInnerHTML={{ __html: sharkCarSvg(prefix) }}
    />
  );
}

export function BrandWordmark({ collapsed = false, className }: { collapsed?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <SharkCarMark className="size-10 transition-transform duration-300 hover:-rotate-6 hover:scale-110" />
      {!collapsed && (
        <span className="leading-tight">
          <span className="block font-semibold tracking-tight">Garage Control</span>
          <span className="block text-[10px] uppercase tracking-[0.18em] text-muted-foreground">sua garagem digital</span>
        </span>
      )}
    </span>
  );
}
