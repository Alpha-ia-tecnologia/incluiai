import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PATH_HEADER, loginHref } from "./login-return";

/** Sem sessão: vai ao login levando o endereço da página, para voltar a ela depois de entrar. */
export async function redirectToLogin(): Promise<never> {
  redirect(loginHref((await headers()).get(PATH_HEADER)));
}
