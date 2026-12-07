import sharp from "sharp";
import type { BrandColors } from "./palette.ts";

// O ícone que fica na tela inicial do celular e o manifesto que o celular lê para criá-lo.

export const ICON_SIZES = [48, 180, 192, 512] as const;
export type IconSize = (typeof ICON_SIZES)[number];
export const isIconSize = (value: number): value is IconSize => (ICON_SIZES as readonly number[]).includes(value);

// O celular recorta o ícone em círculo: o desenho fica dentro do quadrado inscrito na área segura.
const LOGO_SHARE = 0.56;
const SPROUT_SHARE = 0.5;

// O mesmo broto da entrada (lucide "sprout"), em 24 × 24.
const SPROUT = "M14 9.536V7a4 4 0 0 1 4-4h1.5a.5.5 0 0 1 .5.5V5a4 4 0 0 1-4 4 4 4 0 0 0-4 4c0 2 1 3 1 5a5 5 0 0 1-1 3M4 9a5 5 0 0 1 8 4 5 5 0 0 1-8-4M5 21h14";

const sproutSvg = (side: number) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 24 24" fill="none" stroke="#ffffff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${SPROUT}"/></svg>`);

/** Com `logo` (imagem já pronta para desenhar), ele no centro; sem, o broto. O fundo cobre o quadrado inteiro. */
export async function drawAppIcon(size: number, { logo, background }: { logo: Buffer | null; background: string }): Promise<Buffer> {
  const side = Math.round(size * (logo ? LOGO_SHARE : SPROUT_SHARE));
  const drawing = logo
    ? await sharp(logo).resize(side, side, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer()
    : sproutSvg(side);
  return sharp({ create: { width: size, height: size, channels: 3, background } })
    .composite([{ input: drawing, gravity: "centre" }])
    .removeAlpha()
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** `place`: o município, quando há; `version`: a da marca, para o celular trocar o ícone quando o logo muda. */
export function appManifest({ place, colors, version }: { place: string | null; colors: BrandColors; version: string }) {
  const icon = (size: IconSize) => `/marca/icone/${size}${version ? `?${version}` : ""}`;
  return {
    id: "/",
    name: place ? `IncluiEdu · ${place}` : "IncluiEdu",
    short_name: "IncluiEdu",
    description: "O acompanhamento do Atendimento Educacional Especializado na rede municipal.",
    lang: "pt-BR",
    start_url: "/",
    scope: "/",
    // Janela própria com voltar e recarregar: no "standalone", o iPhone não deixa sair de um arquivo aberto.
    display: "minimal-ui" as const,
    background_color: "#f3f6f8",
    theme_color: colors.menu,
    icons: ([192, 512] as const).flatMap((size) => (["any", "maskable"] as const).map((purpose) => ({ src: icon(size), sizes: `${size}x${size}`, type: "image/png", purpose }))),
  };
}
