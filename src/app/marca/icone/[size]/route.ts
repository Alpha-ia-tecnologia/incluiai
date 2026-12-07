import { currentTenant, platformDb } from "@/lib/prisma";
import { drawAppIcon, isIconSize } from "@/lib/branding/app-icon";
import { logoPng, type Logo } from "@/lib/branding/logo";
import { DEFAULT_BRAND, derivePalette } from "@/lib/branding/palette";
import { brandOf } from "@/lib/tenant";

// O ícone da tela inicial: o logo do município num quadrado branco; sem logo, o broto na cor da marca.
export async function GET(request: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = Number((await params).size);
  if (!isIconSize(size)) return new Response("Não encontrado.", { status: 404 });
  const tenant = await currentTenant();
  const municipality = tenant.kind === "municipio" ? tenant.municipality : null;
  const row = municipality?.logoType ? await platformDb().municipality.findUnique({ where: { id: municipality.id }, select: { logo: true, logoType: true } }) : null;
  const logo: Logo | null = row?.logo && row.logoType ? { data: Buffer.from(row.logo), type: row.logoType as Logo["type"] } : null;
  const colors = municipality ? derivePalette(brandOf(municipality).colors).colors : DEFAULT_BRAND;
  const png = await drawAppIcon(size, logo ? { logo: await logoPng(logo, size), background: "#ffffff" } : { logo: null, background: colors.primary });
  const current = municipality ? new URL(request.url).searchParams.get("v") === String(municipality.updatedAt.getTime()) : false;
  return new Response(new Uint8Array(png), {
    headers: { "Content-Type": "image/png", "Cache-Control": current ? "public, max-age=31536000, immutable" : "public, max-age=3600" },
  });
}
