import type { ServiceType } from "@/types/db";

export interface ServiceOption {
  name: string;
  serviceType: ServiceType;
}

/**
 * Serviços comuns para escolher ao registrar uma manutenção, agrupados por
 * sistema do carro (mesmos grupos dos modelos de plano).
 */
export const COMMON_SERVICES: { group: string; items: ServiceOption[] }[] = [
  {
    group: "Motor",
    items: [
      { name: "Troca de óleo do motor", serviceType: "replace" },
      { name: "Troca de óleo e filtro de óleo", serviceType: "replace" },
      { name: "Filtro de óleo", serviceType: "replace" },
      { name: "Filtro de ar do motor", serviceType: "replace" },
      { name: "Kit correia dentada (correia + tensor)", serviceType: "replace" },
      { name: "Correia dentada", serviceType: "replace" },
      { name: "Correia de acessórios", serviceType: "replace" },
      { name: "Junta da tampa de válvulas", serviceType: "replace" },
      { name: "Limpeza do corpo de borboleta (TBI)", serviceType: "clean" },
      { name: "Sistema de escape", serviceType: "inspect" },
    ],
  },
  {
    group: "Ignição e alimentação",
    items: [
      { name: "Velas de ignição", serviceType: "replace" },
      { name: "Cabos de vela", serviceType: "replace" },
      { name: "Bobina de ignição", serviceType: "replace" },
      { name: "Filtro de combustível", serviceType: "replace" },
      { name: "Limpeza de bicos injetores", serviceType: "clean" },
    ],
  },
  {
    group: "Arrefecimento",
    items: [
      { name: "Fluido de arrefecimento", serviceType: "replace" },
      { name: "Bomba d'água", serviceType: "replace" },
      { name: "Mangueiras e radiador", serviceType: "inspect" },
      { name: "Válvula termostática", serviceType: "replace" },
    ],
  },
  {
    group: "Freios",
    items: [
      { name: "Pastilhas de freio", serviceType: "replace" },
      { name: "Discos de freio", serviceType: "replace" },
      { name: "Lonas/sapatas de freio", serviceType: "replace" },
      { name: "Fluido de freio", serviceType: "replace" },
    ],
  },
  {
    group: "Transmissão e direção",
    items: [
      { name: "Óleo de câmbio", serviceType: "replace" },
      { name: "Kit de embreagem", serviceType: "replace" },
      { name: "Fluido da direção hidráulica", serviceType: "replace" },
    ],
  },
  {
    group: "Rodas, pneus e suspensão",
    items: [
      { name: "Alinhamento", serviceType: "adjust" },
      { name: "Balanceamento", serviceType: "adjust" },
      { name: "Alinhamento e balanceamento", serviceType: "adjust" },
      { name: "Rodízio de pneus", serviceType: "adjust" },
      { name: "Troca de pneus", serviceType: "replace" },
      { name: "Amortecedores", serviceType: "replace" },
      { name: "Buchas, pivôs e terminais", serviceType: "replace" },
    ],
  },
  {
    group: "Elétrica e conforto",
    items: [
      { name: "Bateria", serviceType: "replace" },
      { name: "Lâmpadas", serviceType: "replace" },
      { name: "Palhetas do limpador", serviceType: "replace" },
      { name: "Filtro de cabine (ar-condicionado)", serviceType: "replace" },
      { name: "Higienização do ar-condicionado", serviceType: "clean" },
    ],
  },
  {
    group: "Geral",
    items: [
      { name: "Revisão geral", serviceType: "inspect" },
      { name: "Diagnóstico com scanner", serviceType: "test" },
    ],
  },
];

export const SERVICE_TYPE_OPTIONS: { value: ServiceType; label: string }[] = [
  { value: "replace", label: "Troca / substituição" },
  { value: "inspect", label: "Inspeção" },
  { value: "adjust", label: "Ajuste" },
  { value: "clean", label: "Limpeza" },
  { value: "lubricate", label: "Lubrificação" },
  { value: "test", label: "Teste" },
  { value: "other", label: "Outro" },
];

export const MAINTENANCE_KIND_OPTIONS = [
  { value: "preventive", label: "Preventiva (revisão / prazo)" },
  { value: "corrective", label: "Corretiva (quebrou / defeito)" },
] as const;
