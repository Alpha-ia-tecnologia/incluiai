import { expect, test } from "@playwright/test";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "../prisma/demo-data.mjs";
import { LOADING_TEXT } from "../src/lib/loading-watch.ts";
import { holdActions } from "./hold-actions.mjs";

async function login(page, role) {
  await page.goto("/login");
  await page.locator("#email").fill(DEMO_ACCOUNTS[role].email);
  await page.locator("#password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /Entrar/ }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

/**
 * Segura a tela que o navegador pede ao trocar de rota (RSC) num caminho, até `release()`, como numa
 * conexão lenta. A busca antecipada (prefetch) passa: é ela que traz o esqueleto do loading.tsx.
 */
async function holdPage(page, pathname) {
  let open = () => {};
  const gate = new Promise((resolve) => { open = resolve; });
  await page.route((url) => url.pathname === pathname, async (route) => {
    const request = route.request();
    if (request.method() === "GET" && request.headers().rsc && !request.headers()["next-router-prefetch"]) await gate;
    await route.continue();
  });
  return { release: () => open() };
}

const bar = (page) => page.locator(".nav-progress");
const note = (page) => page.locator("[data-carregando]");

test.describe("carregando", () => {
  test("abrir uma tela devagar: barra e esqueleto na hora, aviso aos 3 s, tentar de novo aos 20 s", async ({ page }) => {
    await page.clock.install();
    const held = await holdPage(page, "/dossie");
    // Como quem abre a tela e depois clica: o link do menu já buscou o esqueleto (prefetch). A busca vem em
    // duas: a árvore das rotas e, depois, o que vai até o loading.tsx; é a segunda que traz o esqueleto.
    const prefetched = page.waitForResponse((response) => {
      const headers = response.request().headers();
      return new URL(response.url()).pathname === "/dossie" && Boolean(headers["next-router-prefetch"]) && !headers["next-router-segment-prefetch"];
    });
    await login(page, "professor_aee");
    await prefetched;
    await page.getByRole("navigation", { name: "Navegação principal" }).getByRole("link", { name: "Dossiê de evidências" }).click();
    await expect(bar(page)).toHaveAttribute("data-active", "true");
    await expect(page.getByRole("status").filter({ hasText: "Carregando o dossiê" })).toBeAttached();
    await expect(note(page)).toHaveText("");
    await page.clock.fastForward(3000);
    await expect(note(page)).toContainText(LOADING_TEXT.pagina);
    await page.clock.fastForward(17_000);
    await expect(note(page)).toContainText(LOADING_TEXT.parado);
    await expect(note(page).getByRole("link", { name: LOADING_TEXT.retry })).toHaveAttribute("href", "/dossie");
    held.release();
    await expect(page.getByRole("heading", { level: 1, name: "Dossiê de evidências" })).toBeVisible();
    await expect(bar(page)).not.toHaveAttribute("data-active", "true");
    await expect(note(page)).toHaveText("");
  });

  test("filtrar a lista: a barra acende até a lista chegar", async ({ page }) => {
    await login(page, "professor_aee");
    await page.goto("/estudantes");
    const held = await holdPage(page, "/estudantes");
    await page.getByRole("search", { name: "Filtrar estudantes" }).getByRole("searchbox").fill("Ravi");
    await expect(bar(page)).toHaveAttribute("data-active", "true");
    held.release();
    await expect(page).toHaveURL(/q=Ravi/);
    await expect(bar(page)).not.toHaveAttribute("data-active", "true");
  });

  test("salvar devagar: a barra acende e, aos 3 s, avisa que a conexão está lenta", async ({ page }) => {
    await page.clock.install();
    await login(page, "professor_aee");
    await page.goto("/avisos");
    const held = await holdActions(page);
    await page.getByRole("button", { name: "Salvar as preferências" }).click();
    await expect(bar(page)).toHaveAttribute("data-active", "true");
    await page.clock.fastForward(3000);
    await expect(note(page)).toContainText(LOADING_TEXT.envio);
    await expect(note(page).getByRole("link")).toHaveCount(0);
    held.release();
    await expect(page.getByText("Preferências salvas.")).toBeVisible();
    await expect(bar(page)).not.toHaveAttribute("data-active", "true");
    await expect(note(page)).toHaveText("");
  });
});
