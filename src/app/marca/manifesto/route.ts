import { appManifest } from "@/lib/branding/app-icon";
import { DEFAULT_BRAND, derivePalette } from "@/lib/branding/palette";
import { currentTenant } from "@/lib/prisma";
import { brandOf, brandVersion } from "@/lib/tenant";

// Numa rota, e não em app/manifest.ts: o nome, as cores e o ícone são os do município do endereço, e o
// painel da plataforma não tem manifesto.
export async function GET() {
  const tenant = await currentTenant();
  const municipality = tenant.kind === "municipio" ? tenant.municipality : null;
  const manifest = appManifest({
    place: municipality?.name ?? null,
    colors: municipality ? derivePalette(brandOf(municipality).colors).colors : DEFAULT_BRAND,
    version: municipality ? brandVersion(municipality) : "",
  });
  return Response.json(manifest, { headers: { "Content-Type": "application/manifest+json; charset=utf-8", "Cache-Control": "public, max-age=3600" } });
}
