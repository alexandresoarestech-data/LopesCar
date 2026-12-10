const intFmt = new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 });
const dec1 = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export function formatKm(km: number | null | undefined, suffix = true): string {
  if (km === null || km === undefined || Number.isNaN(km)) return "—";
  return `${intFmt.format(Math.round(km))}${suffix ? " km" : ""}`;
}

export function formatNumber(n: number | null | undefined, decimals = 0): string {
  if (n === null || n === undefined || Number.isNaN(n)) return "—";
  return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(n);
}

export function formatKml(kml: number | null | undefined): string {
  if (kml === null || kml === undefined) return "—";
  return `${dec1.format(kml)} km/l`;
}

export function formatLiters(l: number | null | undefined): string {
  if (l === null || l === undefined) return "—";
  return `${formatNumber(l, 2)} L`;
}

export function pluralize(n: number, singular: string, plural: string): string {
  return `${n} ${n === 1 ? singular : plural}`;
}

/** Mantém apenas dígitos. */
export function digits(value: string): string {
  return value.replace(/\D/g, "");
}

export function formatPlate(plate: string | null | undefined): string {
  if (!plate) return "—";
  return plate.length === 7 ? `${plate.slice(0, 3)}-${plate.slice(3)}` : plate;
}

export function normalizePlate(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function isValidPlate(plate: string): boolean {
  // padrão antigo (ABC1234) e Mercosul (ABC1D23)
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(plate);
}
