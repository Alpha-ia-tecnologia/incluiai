import { expect, test } from "@playwright/test";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_STUDENTS } from "../prisma/demo-data.mjs";
import { SESSION_ENDED } from "../src/lib/action-result.ts";
import { CONTENT_ID } from "../src/lib/landmarks.ts";
import { expectWaiting, holdActions } from "./hold-actions.mjs";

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

test.describe("formulários", () => {
  test("salvar que falha mantém o que foi escrito", async ({ page, context }) => {
    await login(page, "professor_aee");
    // O estudo de caso do Ravi está em andamento (o de Dante já foi concluído e aparece como relatório).
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.ravi.name)}/estudo-de-caso`);
    const field = page.locator(`#${CONTENT_ID} form textarea:visible`).first();
    const typed = `Texto escrito antes de a sessão cair ${Date.now().toString(36)}`;
    await field.fill(typed);

    await context.clearCookies();
    await page.getByRole("button", { name: "Salvar rascunho" }).click();

    await expect(page.getByRole("alert").filter({ hasText: SESSION_ENDED })).toBeVisible();
    await expect(field).toHaveValue(typed);
  });

  test("sem conexão ao salvar: aviso no formulário, que continua na tela com o que foi escrito", async ({ page }) => {
    await login(page, "professor_aee");
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.dante.name)}/atendimentos-aee`);
    const note = page.locator('form textarea[name="note"]');
    const typed = `Observação escrita sem internet ${Date.now().toString(36)}`;
    await note.fill(typed);
    // Só o envio cai: a ação do servidor (POST com Next-Action) não chega.
    await page.route("**/*", (route) => (route.request().method() === "POST" && route.request().headers()["next-action"] ? route.abort("internetdisconnected") : route.continue()));
    await page.getByRole("button", { name: "Registrar atendimento" }).click();

    await expect(page.getByRole("alert").filter({ hasText: "Não foi possível confirmar o salvamento" })).toBeVisible();
    await expect(note).toHaveValue(typed);

    // O estudo de caso do Ravi está em andamento (o de Dante já foi concluído e aparece como relatório).
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.ravi.name)}/estudo-de-caso`);
    const field = page.locator(`#${CONTENT_ID} form textarea:visible`).first();
    const caseText = `Estudo de caso escrito sem internet ${Date.now().toString(36)}`;
    await field.fill(caseText);
    await page.getByRole("button", { name: "Salvar rascunho" }).click();

    await expect(page.getByRole("alert").filter({ hasText: "Não foi possível confirmar o salvamento" })).toBeVisible();
    await expect(field).toHaveValue(caseText);
  });

  test("planejamento DUA: sem conexão avisa, e salva sozinho quando a conexão volta", async ({ page, context }) => {
    await login(page, "professor_sala");
    await page.goto("/planejamento");
    await page.locator("#novo-titulo").fill(`Teste Playwright DUA ${Date.now().toString(36)}`);
    await page.getByRole("button", { name: "Começar o planejamento" }).click();
    const objective = page.locator("#dua-objetivo");
    await expect(objective).toBeVisible();

    await context.setOffline(true);
    await objective.fill("Objetivo escrito com a internet caída.");
    await expect(page.getByRole("alert").filter({ hasText: "Não foi possível salvar" })).toBeVisible();

    await context.setOffline(false);
    await expect(page.getByRole("status").filter({ hasText: "Tudo salvo" })).toBeVisible();
    await page.reload();
    await expect(page.locator("#dua-objetivo")).toHaveValue("Objetivo escrito com a internet caída.");
  });

  test("salvar com sucesso limpa o formulário de cadastro", async ({ page }) => {
    await login(page, "secretaria");
    await page.goto("/cadastros");
    const name = `EMEF Teste Formulário ${Date.now().toString(36)}`;
    await page.locator("#school-name").fill(name);
    await page.locator("#nova-escola select").selectOption({ label: "Zona urbana" });
    const saveSchool = page.getByRole("button", { name: "Salvar escola" });
    const held = await holdActions(page);
    await saveSchool.click();
    await expectWaiting(page, saveSchool, "Salvando a escola…");
    await saveSchool.click({ force: true });
    expect(held.sent()).toBe(1);
    held.release();

    await expect(page.locator(`#${CONTENT_ID} table`)).toContainText(name);
    await expect(page.locator("#school-name")).toHaveValue("");
    await expect(page.locator("#nova-escola").getByRole("status").filter({ hasText: "Escola salva." })).toBeVisible();
  });

  test("cadastros: salvar a turma espera e confirma", async ({ page }) => {
    await login(page, "secretaria");
    await page.goto("/cadastros");
    const form = page.locator("#nova-turma form");
    await form.getByLabel(/Nome da turma/).selectOption({ label: "Outro (digitar)" });
    await form.getByPlaceholder("Ex.: Turma Girassol").fill(`Turma Teste ${Date.now().toString(36)}`);
    const save = form.getByRole("button", { name: "Salvar turma" });
    const held = await holdActions(page);
    await save.click();
    await expectWaiting(page, save, "Salvando a turma…");
    held.release();
    await expect(form.getByRole("status").filter({ hasText: "Turma salva." })).toBeVisible();
  });

  test("estudo de caso: o rascunho espera, com os dois botões travados, e a confirmação recebe o foco", async ({ page }) => {
    await login(page, "professor_aee");
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.ravi.name)}/estudo-de-caso`);
    const draft = page.getByRole("button", { name: "Salvar rascunho" });
    const conclude = page.getByRole("button", { name: "Concluir estudo de caso" });
    const held = await holdActions(page);
    await draft.click();
    await expectWaiting(page, draft, "Salvando o rascunho…");
    await expect(conclude).toBeDisabled();
    await expect(conclude).not.toHaveAttribute("aria-busy", "true");
    held.release();
    await page.waitForURL(/estudo-de-caso\?salvo=1/);
    await expect(page.locator(`#${CONTENT_ID}`).getByRole("status").filter({ hasText: "Rascunho salvo." })).toBeFocused();
  });

  test("Como aprende (formulário completo): salvar espera e leva ao perfil salvo", async ({ page }) => {
    await login(page, "professor_aee");
    await page.goto(`${await studentPath(page, DEMO_STUDENTS.dante.name)}/perfil?modo=formulario`);
    const save = page.getByRole("button", { name: "Salvar informações" });
    const held = await holdActions(page);
    await save.click();
    await expectWaiting(page, save, "Salvando o perfil…");
    held.release();
    await page.waitForURL(/perfil\?salvo=\d+/);
    await expect(page.locator(`#${CONTENT_ID}`).getByRole("status").filter({ hasText: "Perfil salvo." })).toBeFocused();
  });
});
