import "server-only";
import { cookies, headers } from "next/headers";
import { MunicipalityUnavailableError, currentTenant, isPlatformArea, type MunicipalityRecord, type Tenant } from "./prisma";
import { platformDomain, secureCookies } from "./env-config";
import { DEFAULT_BRAND, normalizeHex, type BrandColors } from "./branding/palette";
import { municipalityAddress, requestHost } from "./tenancy-core";
import { RETURN_COOKIE, RETURN_COOKIE_MAX_AGE_S, afterLoginPath } from "./login-return";

export type MunicipalityBrand = { name: string; logoUrl: string | null; colors: BrandColors };

/** A versão da marca, para o navegador trocar o logo e o ícone guardados quando ela muda. */
export const brandVersion = ({ updatedAt }: { updatedAt: Date }) => `v=${updatedAt.getTime()}`;

export const versioned = (path: string, updatedAt: Date) => `${path}?${brandVersion({ updatedAt })}`;

export function brandOf(municipality: MunicipalityRecord): MunicipalityBrand {
  return {
    name: municipality.name,
    logoUrl: municipality.logoType ? versioned("/marca/logo", municipality.updatedAt) : null,
    colors: {
      primary: normalizeHex(municipality.primaryColor) ?? DEFAULT_BRAND.primary,
      menu: normalizeHex(municipality.menuColor) ?? DEFAULT_BRAND.menu,
    },
  };
}

export const isAvailable = (tenant: Tenant) =>
  tenant.kind === "unico" || tenant.kind === "plataforma" || (tenant.kind === "municipio" && tenant.municipality?.status === "ativo");

export async function currentBrand(): Promise<MunicipalityBrand | null> {
  const tenant = await currentTenant();
  return tenant.kind === "municipio" && tenant.municipality?.status === "ativo" ? brandOf(tenant.municipality) : null;
}

export async function unavailableResponse(): Promise<Response | null> {
  const tenant = await currentTenant();
  if (tenant.kind === "unico" || (tenant.kind === "municipio" && tenant.municipality?.status === "ativo")) return null;
  if (tenant.kind === "plataforma") return new Response("Não encontrado.", { status: 404 });
  const { message, status } = new MunicipalityUnavailableError(tenant);
  return new Response(message, { status, headers: status === 503 ? { "Retry-After": "300" } : {} });
}

/**
 * Depois de entrar: a página de onde a pessoa saiu, se for da mesma área; senão, o início.
 * O login passa o `voltar` do formulário (null: nenhum); os passos seguintes leem o cookie.
 */
export async function homeAfterLogin(returnTo?: string | null): Promise<string> {
  const store = await cookies();
  const saved = returnTo === undefined ? store.get(RETURN_COOKIE)?.value ?? null : returnTo;
  if (store.has(RETURN_COOKIE)) store.delete(RETURN_COOKIE);
  return afterLoginPath(saved, { platform: await isPlatformArea() });
}

/** Guarda o lugar de volta enquanto a pessoa passa pela nova senha ou pelas duas etapas. */
export async function rememberReturn(returnTo: string | null): Promise<void> {
  const store = await cookies();
  if (!returnTo) {
    if (store.has(RETURN_COOKIE)) store.delete(RETURN_COOKIE);
    return;
  }
  store.set(RETURN_COOKIE, returnTo, { httpOnly: true, sameSite: "lax", secure: secureCookies(), maxAge: RETURN_COOKIE_MAX_AGE_S, path: "/" });
}

export async function addressOf(slug: string): Promise<string> {
  const list = await headers();
  const host = requestHost((name) => list.get(name));
  const local = /^(localhost|127\.|\[::1\])|\.localhost(:\d+)?$/.test(host ?? "");
  const protocol = list.get("x-forwarded-proto")?.split(",")[0].trim() || (local ? "http" : "https");
  return municipalityAddress(slug, platformDomain() ?? "", host, protocol);
}
