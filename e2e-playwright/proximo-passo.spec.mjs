import { expect, test } from "@playwright/test";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, DEMO_STUDENTS } from "../prisma/demo-data.mjs";

async function login(page, role) {
  await page.goto("/login");
  await page.locator("#email").fill(DEMO_ACCOUNTS[role].email);
  await page.locator("#password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /Entrar/ }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

const primary = (page) => page.getByRole("link", { name: /^Próximo passo:/ });
const planLink = (page) => page.getByRole("link", { name: "Abrir plano", exact: true });

test("ficha: na aba do próximo passo, o botão principal não leva à própria aba", async ({ page }) => {
  await login(page, "professor_aee");
  await page.goto(`/estudantes?q=${encodeURIComponent(DEMO_STUDENTS.dante.name)}`);
  const path = await page.locator("main a[data-student-link]", { hasText: DEMO_STUDENTS.dante.name }).first().getAttribute("href");

  // Na demonstração, Dante tem plano e perfil e nada atrasado, mas nenhuma atividade aceita: o passo é preparar uma.
  await page.goto(path);
  await expect(primary(page)).toHaveAccessibleName("Próximo passo: Preparar atividade");
  await expect(primary(page)).toHaveAttribute("href", `${path}/atividades`);
  await expect(planLink(page)).toBeVisible();

  // Na aba Atividade, as sugestões já estão na tela: nada de botão para a mesma aba.
  await page.goto(`${path}/atividades`);
  await expect(planLink(page)).toBeVisible();
  await expect(primary(page)).toHaveCount(0);

  // No plano, o botão continua levando à atividade, e "Abrir plano" sai.
  await page.goto(`${path}/ppi`);
  await expect(primary(page)).toHaveAttribute("href", `${path}/atividades`);
  await expect(planLink(page)).toHaveCount(0);
});
