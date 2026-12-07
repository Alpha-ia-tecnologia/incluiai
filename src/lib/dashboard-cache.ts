import "server-only";
import type { SessionUser } from "./auth";
import { loadDashboard, type Dashboard, type DashboardPeriod } from "./dashboard";
import { panelCacheSeconds } from "./env-config";
import { lastWriteOf } from "./own-writes";
import { currentTenant } from "./prisma";
import { createResultCache } from "./result-cache";

// Com poucos estudantes a conta é rápida, e o Painel sai sempre do banco.
const KEEP_FROM_STUDENTS = 50;
const MAX_SAVED = 40;

const globalForPanel = globalThis as unknown as { panelCache?: ReturnType<typeof createResultCache<Dashboard>> };
const cache = () => (globalForPanel.panelCache ??= createResultCache<Dashboard>({ ttlMs: panelCacheSeconds() * 1000, max: MAX_SAVED }));

/**
 * Os números do Painel, guardados por alguns minutos por município, escola e período: trocar de aba ou
 * abrir o Painel da rede não refaz a conta inteira. O perfil e a escola da pessoa entram na chave, porque
 * decidem o que ela vê. Quem gravou algo depois da conta recebe os números refeitos.
 */
export async function savedDashboard(user: SessionUser, options: { period: DashboardPeriod; school?: unknown }): Promise<Dashboard> {
  const tenant = await currentTenant();
  const school = typeof options.school === "string" && /^[\w-]{1,40}$/.test(options.school) ? options.school : "";
  const key = [tenant.kind === "municipio" ? tenant.slug : tenant.kind, user.role, user.schoolId ?? "", school, options.period].join("|");
  return cache().get(key, () => loadDashboard(user, { ...options, school }), {
    notBefore: lastWriteOf(user.id),
    keep: (data) => data.overview.students >= KEEP_FROM_STUDENTS,
  });
}
