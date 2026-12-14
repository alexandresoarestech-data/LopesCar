import Link from "next/link";
import { Car, Gauge, Wallet, Wrench } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SharkCarMark } from "@/components/brand/logo";

export default function Home() {
  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden">
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(229,9,20,0.16),_transparent_34rem)]" />
      <header className="relative z-10 flex h-16 items-center justify-between border-b border-border px-5 md:px-10">
        <div className="flex items-center gap-2 font-semibold">
          <SharkCarMark className="size-10" />
          Garage Control
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" render={<Link href="/login" />} nativeButton={false}>Entrar</Button>
          <Button render={<Link href="/cadastro" />} nativeButton={false}>Criar conta</Button>
        </div>
      </header>
      <section className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col-reverse items-center gap-8 px-5 py-12 md:flex-row md:justify-between md:px-10 md:py-16">
        <div className="max-w-2xl">
          <span className="label-caps text-primary">Sua garagem em um só lugar</span>
          <h1 className="mt-4 text-4xl font-semibold tracking-tight md:text-6xl">
            Controle o carro.<br /><span className="text-primary">Decida com dados.</span>
          </h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-muted-foreground md:text-lg">
            Hodômetro, manutenção, abastecimentos e custos organizados em uma experiência simples e segura.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Button size="lg" render={<Link href="/cadastro" />} nativeButton={false}>Começar agora</Button>
            <Button size="lg" variant="outline" render={<Link href="/login" />} nativeButton={false}>Já tenho conta</Button>
          </div>
        </div>
        <div className="relative shrink-0" aria-hidden>
          <div className="absolute inset-6 rounded-full bg-primary/25 blur-3xl" />
          <SharkCarMark className="animate-float relative size-44 drop-shadow-[0_24px_30px_rgba(0,0,0,.6)] md:size-72" title="" />
        </div>
      </section>
      <section className="relative z-10 mx-auto grid w-full max-w-6xl grid-cols-2 gap-3 px-5 pb-10 md:grid-cols-4 md:px-10">
        {[
          [Gauge, "Hodômetro", "Histórico e projeções"],
          [Wrench, "Manutenção", "Plano personalizado"],
          [Car, "Garagem", "Veículos e documentos"],
          [Wallet, "Custos", "Finanças por veículo"],
        ].map(([Icon, title, description]) => (
          <Card key={String(title)}>
            <CardContent className="py-4">
              <Icon className="mb-3 size-5 text-primary" />
              <p className="font-medium">{String(title)}</p>
              <p className="mt-1 text-xs text-muted-foreground">{String(description)}</p>
            </CardContent>
          </Card>
        ))}
      </section>
    </main>
  );
}
