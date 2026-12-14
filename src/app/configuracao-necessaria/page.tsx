import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function ConfiguracaoNecessariaPage() {
  return (
    <main className="flex min-h-screen items-center justify-center p-5">
      <Card className="w-full max-w-lg">
        <CardHeader>
          <div className="mb-2 flex size-10 items-center justify-center rounded-lg bg-warning/10 text-warning">
            <AlertTriangle className="size-5" />
          </div>
          <CardTitle>Configuração necessária</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-sm text-muted-foreground">
          <p>O Supabase ainda não está configurado neste ambiente.</p>
          <p>Defina <code>NEXT_PUBLIC_SUPABASE_URL</code> e <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> e reinicie o servidor.</p>
          <Button render={<Link href="/" />} nativeButton={false} variant="outline">Voltar ao início</Button>
        </CardContent>
      </Card>
    </main>
  );
}
