// Ícone e manifesto da tela inicial: node --test src/lib/branding/app-icon.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import sharp from "sharp";
import { ICON_SIZES, appManifest, drawAppIcon, isIconSize } from "./app-icon.ts";
import { DEFAULT_BRAND } from "./palette.ts";

const pixel = async (png, x, y) => {
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (y * info.width + x) * info.channels;
  return `#${[...data.subarray(at, at + 3)].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
};

test("o manifesto leva o nome do município, as cores dele e os ícones", () => {
  const manifest = appManifest({ place: "Codó", colors: { primary: "#1d5f3a", menu: "#2a1650" }, version: "v=7" });
  assert.equal(manifest.name, "IncluiEdu · Codó");
  assert.equal(manifest.short_name, "IncluiEdu");
  assert.equal(manifest.start_url, "/");
  assert.equal(manifest.lang, "pt-BR");
  // Janela própria, mas com voltar e recarregar: sem eles, um relatório aberto no iPhone não tem saída.
  assert.equal(manifest.display, "minimal-ui");
  assert.equal(manifest.theme_color, "#2a1650");
  assert.deepEqual(manifest.icons.map((icon) => [icon.src, icon.sizes, icon.purpose]), [
    ["/marca/icone/192?v=7", "192x192", "any"],
    ["/marca/icone/192?v=7", "192x192", "maskable"],
    ["/marca/icone/512?v=7", "512x512", "any"],
    ["/marca/icone/512?v=7", "512x512", "maskable"],
  ]);
});

test("sem município, o nome e as cores do IncluiEdu", () => {
  const manifest = appManifest({ place: null, colors: DEFAULT_BRAND, version: "" });
  assert.equal(manifest.name, "IncluiEdu");
  assert.equal(manifest.icons[0].src, "/marca/icone/192");
});

test("só os tamanhos que as telas usam", () => {
  assert.deepEqual([...ICON_SIZES], [48, 180, 192, 512]);
  assert.equal(isIconSize(192), true);
  assert.equal(isIconSize(4000), false);
});

test("com logo: quadrado branco, sem transparência, e o logo longe da borda que o celular corta", async () => {
  const logo = await sharp({ create: { width: 200, height: 100, channels: 4, background: "#aa0000" } }).png().toBuffer();
  const png = await drawAppIcon(192, { logo, background: "#ffffff" });
  const { width, height, hasAlpha } = await sharp(png).metadata();
  assert.deepEqual([width, height, hasAlpha], [192, 192, false]);
  assert.equal(await pixel(png, 96, 96), "#aa0000");
  // Área segura do ícone recortado em círculo: raio de 40% a partir do centro.
  assert.equal(await pixel(png, 18, 96), "#ffffff");
  assert.equal(await pixel(png, 0, 0), "#ffffff");
});

test("sem logo: o broto branco na cor da marca", async () => {
  const png = await drawAppIcon(180, { logo: null, background: "#0a6a9a" });
  assert.equal(await pixel(png, 0, 0), "#0a6a9a");
  const { data } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let white = 0;
  for (let i = 0; i < data.length; i += 3) if (data[i] > 240 && data[i + 1] > 240 && data[i + 2] > 240) white += 1;
  assert.ok(white > 400, `pixels brancos: ${white}`);
});
