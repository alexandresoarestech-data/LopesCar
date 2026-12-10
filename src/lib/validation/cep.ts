export function normalizeCep(value: string): string {
  return value.replace(/\D/g, "");
}

export function isValidCep(value: string): boolean {
  const cep = normalizeCep(value);
  return /^\d{8}$/.test(cep) && cep !== "00000000";
}

export function formatCep(value: string): string {
  const cep = normalizeCep(value);
  return cep.length === 8 ? `${cep.slice(0, 5)}-${cep.slice(5)}` : value;
}
