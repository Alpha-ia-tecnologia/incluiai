import { expect, test } from "@playwright/test";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_STUDENTS } from "../prisma/demo-data.mjs";
import { CONTENT_ID } from "../src/lib/landmarks.ts";

// A moldura no celular: barra de cima que sai ao rolar, barra de salvar no lugar
// da navegação de baixo e o Assistente fora do caminho do conteúdo.
test.describe.configure({ mode: "serial" });

const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

async function login(page, role) {
  await page.goto("/login");
  await page.locator("#email").fill(DEMO_ACCOUNTS[role].email);
  await page.locator("#password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /Entrar/ }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function studentPath(page, name) {
  await page.goto(`/estudantes?q=${encodeURIComponent(name)}`);
  const href = await page.locator("main a[data-student-link]", { hasText: name }).first().getAttribute("href");
  return href.match(/^\/estudantes\/[^/?#]+/)[0];
}

const box = (locator) => locator.evaluate((element) => {
  const { top, bottom, left, right } = element.getBoundingClientRect();
  return { top, bottom, left, right };
});

// O que está no centro do elemento é ele mesmo (nada fixo por cima).
const onTop = (locator) => locator.evaluate((element) => {
  const { left, top, width, height } = element.getBoundingClientRect();
  const hit = document.elementFromPoint(left + width / 2, top + height / 2);
  return Boolean(hit && (hit === element || element.contains(hit)));
});

const scrollInSteps = async (page, to) => {
  const from = await page.evaluate(() => window.scrollY);
  const step = to > from ? 60 : -60;
  for (let y = from + step; step > 0 ? y < to : y > to; y += step) {
    await page.evaluate((value) => window.scrollTo(0, value), y);
    await page.waitForTimeout(30);
  }
  await page.evaluate((value) => window.scrollTo(0, value), to);
  await page.waitForTimeout(350);
};

test.describe("moldura no celular", () => {
  test.use(PHONE);

  test("barra de baixo: a professora tem Planejamento; a coordenação, o Painel", async ({ page }) => {
    const shortcuts = async () => page.getByRole("navigation", { name: "Navegação no celular" }).getByRole("link").allTextContents();
    await login(page, "professor_aee");
    expect(await shortcuts()).toEqual(["Início", "Estudantes", "Planejamento"]);
    await page.context().clearCookies();
    await login(page, "coordenacao");
    expect(await shortcuts()).toEqual(["Início", "Painel", "Estudantes"]);
  });

  test("registro de aula: com um campo em foco, a navegação sai e o Salvar fica à vista", async ({ page }) => {
    await login(page, "professor_aee");
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.dante.name)}/diario`);
    const form = page.locator(`#${CONTENT_ID} form`).filter({ has: page.getByRole("button", { name: /^Salvar/ }) }).first();
    const field = form.locator("textarea").first();
    await field.scrollIntoViewIfNeeded();
    await field.focus();
    await page.waitForTimeout(400);

    const nav = page.getByRole("navigation", { name: "Navegação no celular" });
    const height = page.viewportSize().height;
    await expect.poll(async () => (await box(nav)).top, { message: "a navegação de baixo sai da tela" }).toBeGreaterThanOrEqual(height);

    const save = form.getByRole("button", { name: /^Salvar/ });
    const saveBox = await box(save);
    expect(saveBox.top, "o Salvar está dentro da tela").toBeGreaterThanOrEqual(0);
    expect(saveBox.bottom, "o Salvar está dentro da tela").toBeLessThanOrEqual(height);
    expect(await onTop(save), "nada cobre o Salvar").toBe(true);
    await expect(field).toBeFocused();
  });

  test("registro de aula: fora do formulário, a navegação volta", async ({ page }) => {
    await login(page, "professor_aee");
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.dante.name)}/diario`);
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(400);
    const nav = page.getByRole("navigation", { name: "Navegação no celular" });
    await expect.poll(async () => (await box(nav)).bottom).toBeLessThanOrEqual(page.viewportSize().height);
  });

  test("barra de cima: sai ao rolar para baixo, volta ao rolar para cima e fica com o foco do teclado", async ({ page }) => {
    await login(page, "professor_aee");
    const header = page.getByRole("banner");
    await scrollInSteps(page, 700);
    expect((await box(header)).bottom, "rolando para baixo, a barra sai").toBeLessThanOrEqual(0);
    // A página pode acabar antes de 700 px: sobe a partir de onde ela parou.
    const landed = await page.evaluate(() => window.scrollY);
    expect(landed, "o Início rola o bastante para o teste").toBeGreaterThanOrEqual(300);
    await scrollInSteps(page, landed - 140);
    const shown = await box(header);
    expect(shown.top, "rolando para cima, a barra volta presa no topo").toBe(0);
    expect(shown.bottom - shown.top, "≈ 56 px").toBeLessThanOrEqual(60);

    await page.evaluate(() => window.scrollTo(0, 0));
    // Depois do clique em "Entrar", o Chrome segue o Tab de onde estava o botão
    // (que saiu da página): o primeiro Tab pode ir para o VLibras, no fim do body.
    // O Tab parte do primeiro item da página: marca, busca e, depois, o Assistente.
    await page.getByRole("link", { name: "Pular para o conteúdo" }).focus();
    for (let step = 0; step < 3; step += 1) await page.keyboard.press("Tab");
    const assistant = header.getByRole("button", { name: /assistente/ });
    await expect(assistant, "o Assistente fica na barra de cima").toBeFocused();
    await scrollInSteps(page, 700);
    expect((await box(header)).top, "com o foco do teclado nela, a barra não sai").toBe(0);
  });

  test("Assistente: na barra de cima, e nada fixo cobre o fim do conteúdo", async ({ page }) => {
    await login(page, "familia");
    // A entrada passa por "/" e só depois abre o portal; rolar antes disso rola a página errada.
    await page.waitForURL(/\/familia\//);
    await expect(page.getByRole("banner").getByRole("button", { name: /Abrir o assistente/ })).toBeVisible();
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    const last = page.locator(`#${CONTENT_ID} > *`).last();
    const covered = await last.evaluate((element) => {
      const content = element.getBoundingClientRect();
      // Só o que está na tela: o painel do Menu fechado (dentro de <details>) e o link de pular, fora da tela, têm caixa mas não cobrem nada.
      const onScreen = (item) => { const box = item.getBoundingClientRect(); return box.height > 0 && box.bottom > 0 && box.top < window.innerHeight && item.checkVisibility({ opacityProperty: true, visibilityProperty: true }); };
      const fixed = [...document.querySelectorAll("body *")].filter((item) => getComputedStyle(item).position === "fixed" && onScreen(item));
      return fixed.map((item) => ({ name: item.getAttribute("aria-label") ?? item.className, box: item.getBoundingClientRect() }))
        .filter(({ box }) => box.top < content.bottom && box.bottom > content.top && box.left < content.right && box.right > content.left)
        .map(({ name }) => String(name));
    });
    expect(covered, "o fim da página reserva o espaço da navegação").toEqual([]);
  });
});

test("computador: o Assistente fica na barra de cima, sem flutuar sobre o conteúdo", async ({ page }) => {
  await login(page, "professor_aee");
  const button = page.getByRole("banner").locator('button[aria-controls="assistente-painel"]');
  await expect(button).toBeVisible();
  expect(await button.evaluate((element) => getComputedStyle(element).position)).not.toBe("fixed");
});

test("computador: o painel do Assistente abre dentro da moldura, sem contorno em volta", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await login(page, "professor_aee");
  // Pelo teclado: o foco vai para o painel (o leitor anuncia o diálogo), sem um anel em volta dele todo.
  const button = page.getByRole("banner").locator('button[aria-controls="assistente-painel"]');
  await button.focus();
  await page.keyboard.press("Enter");
  const panel = page.locator("#assistente-painel");
  await expect(panel).toBeVisible();
  const found = await panel.evaluate((element) => {
    const frame = document.querySelector(".app-frame").getBoundingClientRect();
    const own = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return {
      // A moldura vai até 18 px da janela e tem 16 px de respiro por dentro: o painel fica dentro dos dois.
      right: frame.right - own.right,
      bottom: Math.min(frame.bottom, innerHeight - 18) - own.bottom,
      focused: document.activeElement === element,
      outline: style.outlineStyle === "none" || parseFloat(style.outlineWidth) === 0,
    };
  });
  expect(found.right, "o painel não encosta na borda direita da moldura").toBeGreaterThanOrEqual(15);
  expect(found.bottom, "o painel não pisa na faixa do pé da moldura").toBeGreaterThanOrEqual(15);
  expect(found.focused, "o foco vai para o painel").toBe(true);
  expect(found.outline, "sem contorno de foco em volta do painel inteiro").toBe(true);
});
