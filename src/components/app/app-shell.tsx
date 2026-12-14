"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChevronLeft, ChevronRight, Fuel, Gauge, LogOut, Menu, Navigation, Plus, Wrench } from "lucide-react";
import { NAV_ITEMS, MOBILE_PRIMARY } from "@/config/navigation";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { VehicleSelector } from "./vehicle-selector";
import { BrandWordmark, SharkCarMark } from "@/components/brand/logo";
import { RodizioPill } from "@/components/garage/rodizio-pill";
import { logoutAction } from "@/features/auth/actions";
import type { VehicleRow } from "@/types/db";

export function AppShell({ children, vehicles, activeVehicle, region = null }: {
  children: ReactNode;
  vehicles: VehicleRow[];
  activeVehicle: VehicleRow | null;
  region?: { city: string; state: string } | null;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();
  return (
    <div className="min-h-screen bg-background">
      <aside className={`fixed inset-y-0 left-0 z-40 hidden border-r border-border bg-sidebar transition-[width] md:flex md:flex-col ${collapsed ? "w-[72px]" : "w-60"}`}>
        <Link href="/dashboard" className="flex h-16 items-center gap-2 border-b border-border px-4">
          <BrandWordmark collapsed={collapsed} />
        </Link>
        <div className="border-b border-border p-3">
          {!collapsed ? <VehicleSelector vehicles={vehicles} activeId={activeVehicle?.id ?? null} /> : null}
        </div>
        <nav className="flex-1 space-y-1 overflow-y-auto p-2">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                title={collapsed ? item.label : undefined}
                className={`flex h-9 items-center gap-3 rounded-lg px-3 text-sm transition-colors ${active ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"} ${collapsed ? "justify-center" : ""}`}
              >
                <item.icon className="size-4 shrink-0" />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
        <Button variant="ghost" size="icon" className="m-3 self-end" onClick={() => setCollapsed((value) => !value)}>
          {collapsed ? <ChevronRight /> : <ChevronLeft />}
        </Button>
      </aside>

      <div className={`pb-[72px] transition-[padding] md:pb-0 ${collapsed ? "md:pl-[72px]" : "md:pl-60"}`}>
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-border bg-background/95 px-4 backdrop-blur md:px-6">
          <Link href="/dashboard" className="flex items-center gap-2 md:hidden"><SharkCarMark className="size-9" /><span className="font-semibold">Garage Control</span></Link>
          <div className="hidden md:block">
            {activeVehicle && (
              <div className="text-sm">
                <span className="text-muted-foreground">Veículo ativo:</span>{" "}
                <span className="font-medium">{activeVehicle.nickname}</span>
                {activeVehicle.is_demo && <span className="ml-2 rounded-full border border-warning/40 bg-warning/10 px-2 py-0.5 text-xs text-warning">Demonstração</span>}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1">
            <Link
              href="/navegar"
              className="mr-1 hidden h-9 items-center gap-2 rounded-lg bg-primary px-3 text-sm font-semibold text-primary-foreground transition-colors hover:bg-brand-dark md:flex"
            >
              <Navigation className="size-4" />
              Navegar
            </Link>
            <RodizioPill plate={activeVehicle?.plate ?? null} city={region?.city ?? null} state={region?.state ?? null} />
            <Button variant="ghost" size="icon" render={<Link href="/alertas" />} nativeButton={false}><Bell className="size-4" /></Button>
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button size="icon"><Plus /></Button>} />
              <DropdownMenuContent align="end">
                <DropdownMenuItem render={<Link href="/quilometragem" />} nativeButton={false}><Gauge />Registrar KM</DropdownMenuItem>
                <DropdownMenuItem render={<Link href="/abastecimentos" />} nativeButton={false}><Fuel />Abastecimento</DropdownMenuItem>
                <DropdownMenuItem render={<Link href="/manutencao" />} nativeButton={false}><Wrench />Manutenção</DropdownMenuItem>
                <DropdownMenuSeparator />
                <form action={logoutAction}>
                  <DropdownMenuItem render={<button type="submit" className="w-full" />}><LogOut />Sair</DropdownMenuItem>
                </form>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1440px] p-4 md:p-6">{children}</main>
      </div>

      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 grid h-[72px] grid-cols-6 border-t border-border bg-sidebar md:hidden">
        {MOBILE_PRIMARY.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          if (item.href === "/navegar") {
            return (
              <Link key={item.href} href={item.href} className="flex flex-col items-center justify-center gap-1 text-[11px] font-medium text-foreground">
                <span className="flex size-9 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md shadow-primary/30">
                  <item.icon className="size-5" />
                </span>
                {item.label}
              </Link>
            );
          }
          return (
            <Link key={item.href} href={item.href} className={`flex flex-col items-center justify-center gap-1 text-[11px] ${active ? "text-primary" : "text-muted-foreground"}`}>
              <item.icon className="size-5" />
              {item.label}
            </Link>
          );
        })}
        <DropdownMenu>
          <DropdownMenuTrigger className="flex flex-col items-center justify-center gap-1 text-[11px] text-muted-foreground" aria-label="Mais opções">
            <Menu className="size-5" />
            Mais
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" side="top" className="mb-2">
            {NAV_ITEMS.filter((item) => !MOBILE_PRIMARY.some((primary) => primary.href === item.href)).map((item) => (
              <DropdownMenuItem key={item.href} render={<Link href={item.href} />}><item.icon />{item.label}</DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </nav>
    </div>
  );
}
