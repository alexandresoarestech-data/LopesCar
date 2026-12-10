/**
 * Valores monetários são SEMPRE inteiros em centavos (number seguro até 2^53).
 * Nunca use ponto flutuante para somar dinheiro.
 */

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export function formatCents(cents: number | null | undefined): string {
  if (cents === null || cents === undefined || Number.isNaN(cents)) return "—";
  return brl.format(cents / 100);
}

/** Formata preço por litro guardado em milésimos de real (6299 → "R$ 6,299"). */
export function formatMils(mils: number | null | undefined): string {
  if (mils === null || mils === undefined) return "—";
  const reais = Math.trunc(mils / 1000);
  const frac = String(Math.abs(mils % 1000)).padStart(3, "0");
  return `R$ ${reais.toLocaleString("pt-BR")},${frac}`;
}

/**
 * Converte texto digitado pelo usuário em centavos, sem float.
 * Aceita "1.234,56", "1234,56", "1234.56", "R$ 10", "10,5".
 * Retorna null se inválido.
 */
export function parseMoneyToCents(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") {
    if (!Number.isFinite(input)) return null;
    return Math.round(input * 100);
  }
  let s = input.trim().replace(/R\$\s?/i, "").replace(/\s/g, "");
  if (!s) return null;
  const negative = s.startsWith("-");
  if (negative) s = s.slice(1);

  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  let intPart: string;
  let fracPart = "";
  if (lastComma > -1 && lastComma > lastDot) {
    intPart = s.slice(0, lastComma).replace(/\./g, "");
    fracPart = s.slice(lastComma + 1);
  } else if (lastDot > -1 && lastComma === -1 && s.length - lastDot - 1 !== 3) {
    // "1234.56" (ponto decimal) — mas "1.234" é milhar
    intPart = s.slice(0, lastDot);
    fracPart = s.slice(lastDot + 1);
  } else {
    intPart = s.replace(/[.,]/g, "");
  }
  if (!/^\d+$/.test(intPart || "0") || !/^\d*$/.test(fracPart) || fracPart.length > 2) return null;
  const cents = Number(intPart || "0") * 100 + Number((fracPart + "00").slice(0, 2));
  if (!Number.isSafeInteger(cents)) return null;
  return negative ? -cents : cents;
}

/** Converte "6,299" / "6.299" / 6.299 em milésimos de real. */
export function parsePriceToMils(input: string | number | null | undefined): number | null {
  if (input === null || input === undefined || input === "") return null;
  const s = String(input).trim().replace(/R\$\s?/i, "").replace(",", ".");
  if (!/^\d+(\.\d{1,3})?$/.test(s)) return null;
  const [i, f = ""] = s.split(".");
  return Number(i) * 1000 + Number((f + "000").slice(0, 3));
}

/** total em centavos = litros × preço (milésimos) / 10, arredondado. */
export function fuelTotalCents(liters: number, priceMils: number): number {
  // litros com até 3 casas → trabalha em mililitros para evitar float
  const milliliters = Math.round(liters * 1000);
  return Math.round((milliliters * priceMils) / 10000);
}

export function sumCents(values: Array<number | null | undefined>): number {
  return values.reduce<number>((acc, v) => acc + (v ?? 0), 0);
}

/** Divisão inteira arredondada (ex.: custo por km em centavos). */
export function divRound(numerator: number, denominator: number): number | null {
  if (!denominator) return null;
  return Math.round(numerator / denominator);
}
