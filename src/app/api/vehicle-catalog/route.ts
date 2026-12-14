import { NextResponse, type NextRequest } from "next/server";
import { catalogBrands, catalogDetail, catalogModels, catalogYears } from "@/lib/integrations/vehicle-catalog";
import { IntegrationError } from "@/lib/integrations/http";
import { logServerError } from "@/lib/errors";

/**
 * GET /api/vehicle-catalog                       → marcas
 * GET /api/vehicle-catalog?brand=59              → modelos da marca
 * GET /api/vehicle-catalog?brand=59&model=10375  → anos do modelo
 * GET …&year=2025-5                              → detalhe (código FIPE)
 *
 * Dados públicos de catálogo (nenhum dado do usuário): cache de CDN por 24 h
 * protege a cota diária do provedor.
 */
const ID = /^\d{1,6}$/;
const YEAR = /^\d{4,5}-\d$/;

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const brand = params.get("brand");
  const model = params.get("model");
  const year = params.get("year");

  if ((brand && !ID.test(brand)) || (model && !ID.test(model)) || (year && !YEAR.test(year)) || (model && !brand) || (year && !model)) {
    return NextResponse.json({ error: "Parâmetros inválidos." }, { status: 400 });
  }

  try {
    const data = year
      ? await catalogDetail(brand!, model!, year)
      : model
        ? await catalogYears(brand!, model)
        : brand
          ? await catalogModels(brand)
          : await catalogBrands();
    return NextResponse.json(data, {
      headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800" },
    });
  } catch (error) {
    if (error instanceof IntegrationError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    }
    logServerError("vehicle-catalog", error);
    return NextResponse.json({ error: "Catálogo indisponível." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
