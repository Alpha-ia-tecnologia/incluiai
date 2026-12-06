import { expect, test } from "@playwright/test";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_STUDENTS } from "../prisma/demo-data.mjs";
import { SESSION_ENDED } from "../src/lib/action-result.ts";
import { CONTENT_ID } from "../src/lib/landmarks.ts";
import { SESSION_TEXT } from "../src/lib/session-watch.ts";

const MIN = 60_000;

async function enter(page, role) {
  await page.locator("#email").fill(DEMO_ACCOUNTS[role].email);
  await page.locator("#password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /Entrar/ }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

async function login(page, role) {
  await page.goto("/login");
  await enter(page, role);
}

async function studentPath(page, name) {
  await page.goto(`/estudantes?q=${encodeURIComponent(name)}`);
  const href = await page.locator("main a[data-student-link]", { hasText: name }).first().getAttribute("href");
  return href.match(/^\/estudantes\/[^/?#]+/)[0];
}

// O servidor de verdade não envelhece 2 horas num teste: o relógio da sessão responde com horários escolhidos.
async function sessionReplies(page, replies) {
  const calls = [];
  await page.route("**/api/sessao", (route) => {
    const method = route.request().method();
    calls.push(method);
    return route.fulfill({ json: replies[method](Date.now()) });
  });
  return calls;
}

// A pessoa volta à aba: o aviso pergunta ao servidor. Antes, passa o intervalo mínimo entre duas
// perguntas (a própria página, ao abrir, já pode ter perguntado).
async function backToTab(page) {
  await page.clock.fastForward("00:40");
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}

test.describe("sessão", () => {
  test("quase 2 horas sem uso: avisa antes do fim, e Continuar conectado renova", async ({ page }) => {
    await page.clock.install();
    await login(page, "professor_aee");
    await page.goto("/avisos");
    const calls = await sessionReplies(page, {
      GET: (now) => ({ estado: "valida", now, lastSeenAt: now - 116 * MIN, expiresAt: now + 5 * 60 * MIN }),
      POST: (now) => ({ estado: "valida", now, lastSeenAt: now, expiresAt: now + 5 * 60 * MIN }),
    });
    await backToTab(page);
    await page.clock.fastForward("00:20");
    const notice = page.locator('[data-sessao="ociosa"]');
    await expect(notice).toBeVisible();
    await expect(notice).toHaveAttribute("role", "alert");
    await expect(notice).toContainText(/Sua sessão vai terminar em [1-4] minutos? por falta de uso\./);
    await notice.getByRole("button", { name: SESSION_TEXT.continuar }).click();
    await expect(notice).toBeHidden();
    expect(calls).toContain("POST");
  });

  test("perto do limite de 8 horas: diz a hora do fim, sem renovar, e Entendi fecha", async ({ page }) => {
    await page.clock.install();
    await login(page, "professor_aee");
    await page.goto("/avisos");
    const calls = await sessionReplies(page, {
      GET: (now) => ({ estado: "valida", now, lastSeenAt: now, expiresAt: now + 4 * MIN }),
      POST: (now) => ({ estado: "valida", now, lastSeenAt: now, expiresAt: now + 4 * MIN }),
    });
    await backToTab(page);
    await page.clock.fastForward("00:20");
    const notice = page.locator('[data-sessao="limite"]');
    await expect(notice).toContainText(/Sua sessão termina às \d{2}:\d{2}, no limite de 8 horas seguidas\./);
    await expect(notice.getByRole("button", { name: SESSION_TEXT.continuar })).toHaveCount(0);
    await notice.getByRole("button", { name: SESSION_TEXT.entendi }).click();
    await expect(notice).toBeHidden();
    expect(calls).not.toContain("POST");
  });

  test("digitar mantém a sessão: uma renovação a cada 5 minutos, por mais teclas que haja", async ({ page }) => {
    await page.clock.install();
    await login(page, "professor_aee");
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.ravi.name)}/estudo-de-caso`);
    const posts = [];
    page.on("request", (request) => { if (request.url().endsWith("/api/sessao") && request.method() === "POST") posts.push(request); });
    // Só o navegador anda 6 minutos: a consulta (se a aba pedir) responde de acordo; a renovação vai ao servidor.
    await page.route("**/api/sessao", (route) => {
      const now = Date.now();
      return route.request().method() === "GET" ? route.fulfill({ json: { estado: "valida", now, lastSeenAt: now - 6 * MIN, expiresAt: now + 7 * 60 * MIN } }) : route.continue();
    });
    await page.clock.fastForward("06:00");
    const field = page.locator(`#${CONTENT_ID} form textarea:visible`).first();
    // Com a máquina ocupada, a página pode ainda não ter ligado o aviso quando a primeira tecla chega:
    // digita de novo até a renovação sair (uma só, que digitar mais não repete).
    await expect(async () => {
      const renewed = page.waitForResponse((response) => response.url().endsWith("/api/sessao") && response.request().method() === "POST", { timeout: 3000 });
      await field.pressSequentially("O");
      expect((await (await renewed).json()).estado).toBe("valida");
    }).toPass({ timeout: 30000 });
    await field.pressSequentially("bservou mais detalhes");
    await page.waitForTimeout(500);
    expect(posts).toHaveLength(1);
  });

  test("a sessão terminou no meio do texto: entra de novo em outra aba e salva aqui, sem perder nada", async ({ page, context }) => {
    await login(page, "professor_aee");
    const path = `${await studentPath(page, DEMO_STUDENTS.ravi.name)}/estudo-de-caso`;
    await page.goto(path);
    const field = page.locator(`#${CONTENT_ID} form textarea:visible`).first();
    const typed = `Escrito antes de a sessão terminar ${Date.now().toString(36)}`;
    await field.fill(typed);

    await context.clearCookies();
    await page.getByRole("button", { name: "Salvar rascunho" }).click();
    const alert = page.locator(`#${CONTENT_ID} form [role="alert"]`).filter({ hasText: SESSION_ENDED });
    await expect(alert).toBeVisible();
    const link = alert.getByRole("link", { name: SESSION_TEXT.entrar });
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("href", `/login?voltar=${encodeURIComponent(path)}`);

    const popupOpened = page.waitForEvent("popup");
    await link.click();
    const popup = await popupOpened;
    await popup.waitForURL((url) => url.pathname === "/login");
    await enter(popup, "professor_aee");
    await expect(popup).toHaveURL((url) => url.pathname === path);
    await popup.close();

    await page.bringToFront();
    await expect(field).toHaveValue(typed);
    await page.getByRole("button", { name: "Salvar rascunho" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Rascunho salvo" })).toBeVisible();
    await expect(field).toHaveValue(typed);
  });
});
