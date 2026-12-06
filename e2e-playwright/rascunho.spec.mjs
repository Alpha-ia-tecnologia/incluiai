import { expect, test } from "@playwright/test";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_STUDENTS } from "../prisma/demo-data.mjs";
import { CONTENT_ID } from "../src/lib/landmarks.ts";
import { DRAFT_TEXT } from "../src/lib/form-draft.ts";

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

test.describe("rascunho automático", () => {
  test("sem internet: avisa, mantém o texto e guarda quando a conexão volta", async ({ page, context }) => {
    await login(page, "professor_aee");
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.ravi.name)}/estudo-de-caso`);
    const field = page.locator(`#${CONTENT_ID} form textarea:visible`).first();
    const status = page.locator("[data-rascunho]");

    // Só o rascunho cai: a ação do servidor (POST com Next-Action) não chega.
    await page.route("**/*", (route) => (route.request().method() === "POST" && route.request().headers()["next-action"] ? route.abort("internetdisconnected") : route.continue()));
    const typed = `Escrito sem internet ${Date.now().toString(36)}`;
    await field.fill(typed);
    await expect(status).toHaveAttribute("data-rascunho", "sem-conexao");
    await expect(page.getByRole("status").filter({ hasText: DRAFT_TEXT.offline })).toHaveCount(1);
    await expect(field).toHaveValue(typed);

    await page.unroute("**/*");
    await context.setOffline(true);
    await context.setOffline(false);
    await expect(status).toHaveAttribute("data-rascunho", "guardado");
    await expect(status).toContainText(/Guardado automaticamente às \d{2}:\d{2}\./);

    await page.reload();
    await expect(field).toHaveValue(typed);
    await expect(page.locator("[data-rascunho-restaurado]")).toContainText("Você continua de onde parou");
  });
});
