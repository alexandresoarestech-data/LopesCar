import "server-only";
import { isValidCep, normalizeCep } from "@/lib/validation/cep";
import { fetchWithTimeout, IntegrationError } from "./http";

/** https://viacep.com.br — serviço gratuito, sem chave. */
export interface CepAddress {
  cep: string;
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export async function lookupCep(rawCep: string): Promise<CepAddress | null> {
  const cep = normalizeCep(rawCep);
  if (!isValidCep(cep)) throw new IntegrationError("CEP inválido", 400);
  const res = await fetchWithTimeout(`https://viacep.com.br/ws/${cep}/json/`, { timeoutMs: 5000 });
  if (res.status === 400) throw new IntegrationError("CEP inválido", 400);
  if (!res.ok) throw new IntegrationError("Serviço de CEP indisponível", 503);
  const data = (await res.json()) as Record<string, string | boolean>;
  if (data.erro) return null;
  return {
    cep,
    street: String(data.logradouro ?? ""),
    complement: String(data.complemento ?? ""),
    neighborhood: String(data.bairro ?? ""),
    city: String(data.localidade ?? ""),
    state: String(data.uf ?? ""),
  };
}
