export default function FinanceiroPage() {
  return <ModulePage title="Financeiro" description="O módulo avançado de despesas, orçamento e exportação CSV será concluído na próxima etapa." />;
}
function ModulePage({ title, description }: { title: string; description: string }) {
  return <div className="space-y-2"><h1 className="text-2xl font-semibold">{title}</h1><p className="text-sm text-muted-foreground">{description}</p></div>;
}
