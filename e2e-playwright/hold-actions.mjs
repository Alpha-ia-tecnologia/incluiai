import { expect } from "@playwright/test";

/**
 * Segura o envio das ações do servidor (POST com Next-Action) até `release()`, como numa conexão lenta:
 * dá para ver o botão em espera e contar quantos envios saíram.
 */
export async function holdActions(page) {
  let open = () => {};
  const gate = new Promise((resolve) => { open = resolve; });
  let sent = 0;
  await page.route("**/*", async (route) => {
    const request = route.request();
    if (request.method() === "POST" && request.headers()["next-action"]) {
      sent += 1;
      await gate;
    }
    await route.continue();
  });
  return { sent: () => sent, release: () => open() };
}

/** O botão em espera: desligado para um segundo clique, ocupado, e o texto da espera anunciado. */
export async function expectWaiting(page, button, text) {
  await expect(button).toBeDisabled();
  await expect(button).toHaveAttribute("aria-busy", "true");
  await expect(page.getByRole("status").filter({ hasText: text })).toBeVisible();
}
