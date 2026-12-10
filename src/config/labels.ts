import type { PlanStatus } from "@/features/maintenance/domain/engine";

export const FUEL_LABEL: Record<string, string> = {
  gasoline: "Gasolina",
  ethanol: "Etanol",
  flex: "Flex",
  diesel: "Diesel",
  cng: "GNV",
  hybrid: "Híbrido",
  electric: "Elétrico",
  other: "Outro",
  mixed: "Misto",
};

export const TRANSMISSION_LABEL: Record<string, string> = {
  manual: "Manual",
  automatic: "Automático",
  cvt: "CVT",
  automated_manual: "Automatizado",
  dct: "Dupla embreagem",
  other: "Outro",
};

/** Equipamentos que alteram o plano de manutenção (nunca presumidos). */
export const EQUIPMENT_LABEL: Record<string, string> = {
  sunroof: "Teto solar",
  air_conditioning: "Ar-condicionado",
  timing_belt: "Correia dentada",
  timing_chain: "Corrente de comando",
  hydraulic_steering: "Direção hidráulica",
  drum_brakes: "Freio a tambor",
  spark_plug_wires: "Cabos de vela",
  car_audio: "Som automotivo instalado",
};

export const CRITICALITY_LABEL: Record<string, string> = {
  low: "Baixa",
  medium: "Média",
  high: "Alta",
  critical: "Crítica",
};

export const SERVICE_TYPE_LABEL: Record<string, string> = {
  replace: "Substituição",
  inspect: "Inspeção",
  adjust: "Ajuste",
  clean: "Limpeza",
  lubricate: "Lubrificação",
  test: "Teste",
  other: "Outro",
};

export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = {
  ok: "Em dia",
  due_soon: "Próximo do vencimento",
  overdue: "Vencido",
  critical: "Crítico",
  awaiting_inspection: "Aguardando inspeção",
  no_history: "Sem histórico — necessita verificação",
  needs_verification: "Intervalo não confirmado",
  not_applicable: "Não aplicável",
};

export const PLAN_STATUS_TONE: Record<PlanStatus, "success" | "warning" | "danger" | "muted" | "info"> = {
  ok: "success",
  due_soon: "warning",
  overdue: "danger",
  critical: "danger",
  awaiting_inspection: "info",
  no_history: "muted",
  needs_verification: "muted",
  not_applicable: "muted",
};

export const ODOMETER_SOURCE_LABEL: Record<string, string> = {
  initial: "Cadastro",
  manual: "Manual",
  maintenance: "Manutenção",
  fuel: "Abastecimento",
  trip: "Viagem",
  ocr_confirmed: "Leitura por foto (confirmada)",
  correction: "Correção",
  odometer_replacement: "Troca de hodômetro",
};

export const VERIFICATION_LABEL: Record<string, string> = {
  verified: "Verificada com fonte",
  unverified: "Não verificada (informada pelo usuário)",
  conflicting: "Fontes conflitantes",
  not_found: "Não confirmada",
};

export const WISHLIST_CATEGORY_LABEL: Record<string, string> = {
  engine: "Motor",
  mechanics: "Mecânica",
  suspension: "Suspensão",
  brakes: "Freios",
  wheels_tires: "Rodas e pneus",
  car_audio: "Som automotivo",
  aesthetics: "Estética",
  lighting: "Iluminação",
  interior: "Interior",
  comfort: "Conforto",
  safety: "Segurança",
  accessories: "Acessórios",
  maintenance: "Manutenção",
};

export const WISHLIST_STATUS_LABEL: Record<string, string> = {
  desired: "Desejado",
  researching: "Pesquisando",
  quoting: "Cotando",
  awaiting_purchase: "Aguardando compra",
  purchased: "Comprado",
  awaiting_installation: "Aguardando instalação",
  installed: "Instalado",
  cancelled: "Cancelado",
};

export const WISHLIST_STATUS_ORDER = [
  "desired", "researching", "quoting", "awaiting_purchase", "purchased", "awaiting_installation", "installed", "cancelled",
] as const;

export const PRIORITY_LABEL: Record<string, string> = { low: "Baixa", medium: "Média", high: "Alta", urgent: "Urgente" };
export const PRIORITY_ORDER: Record<string, number> = { urgent: 0, high: 1, medium: 2, low: 3 };

export const COMPATIBILITY_STATUS_LABEL: Record<string, string> = {
  unverified: "Não verificada",
  confirmed: "Confirmada (com fonte)",
  partial: "Parcial / com restrições",
  incompatible: "Incompatível",
};

export const AVAILABILITY_LABEL: Record<string, string> = {
  not_checked: "Não consultado",
  awaiting_quote: "Aguardando orçamento",
  confirmed: "Disponibilidade confirmada",
  unavailable: "Indisponível",
};

export const DOCUMENT_CATEGORY_LABEL: Record<string, string> = {
  owner_manual: "Manual do proprietário",
  invoice: "Nota fiscal",
  maintenance_receipt: "Comprovante de manutenção",
  vehicle_document: "Documento do veículo",
  insurance_policy: "Apólice de seguro",
  part_warranty: "Garantia de peça",
  payment_receipt: "Comprovante de pagamento",
  service_photo: "Foto de serviço",
  other: "Outro",
};

export const TRIP_STATUS_LABEL: Record<string, string> = {
  planned: "Planejada",
  in_progress: "Em andamento",
  completed: "Concluída",
  cancelled: "Cancelada",
};

export const PAYMENT_METHODS = ["Pix", "Cartão de crédito", "Cartão de débito", "Dinheiro", "Boleto", "Outro"];

export const PLACE_CATEGORIES: { code: string; label: string; query: string }[] = [
  { code: "auto_parts", label: "Lojas de autopeças", query: "loja de autopeças" },
  { code: "mechanic", label: "Oficinas mecânicas", query: "oficina mecânica" },
  { code: "auto_electric", label: "Autoelétricas", query: "auto elétrica" },
  { code: "tires", label: "Lojas de pneus", query: "loja de pneus" },
  { code: "tire_repair", label: "Borracharias", query: "borracharia" },
  { code: "car_audio", label: "Som automotivo", query: "loja de som automotivo" },
  { code: "auto_center", label: "Centros automotivos", query: "centro automotivo" },
  { code: "suspension", label: "Especialistas em suspensão", query: "especialista em suspensão automotiva" },
  { code: "ac", label: "Ar-condicionado automotivo", query: "ar condicionado automotivo" },
  { code: "dealer", label: "Concessionárias", query: "concessionária" },
  { code: "gas_station", label: "Postos de combustível", query: "posto de combustível" },
];

export const RADIUS_OPTIONS_KM = [2, 5, 10, 20, 50];
