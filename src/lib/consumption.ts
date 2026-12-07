import "server-only";
import { municipalityDb, platformDb } from "./prisma";
import { monthIndex, monthStart } from "./dates";
import { estimateCost, readPrices, sumUsage, type AiUse, type PriceList } from "./ai-usage-core";
import { isLinkedRole, isRole } from "./roles";

export type AiSettings = { rate: number | null; prices: PriceList };

/** Câmbio e preços da estimativa de custo, cadastrados no painel da plataforma. */
export async function aiSettings(): Promise<AiSettings> {
  const saved = await platformDb().platformSettings.findFirst({ select: { dollarRate: true, aiPrices: true } });
  return { rate: saved?.dollarRate ?? null, prices: readPrices(saved?.aiPrices) };
}

export async function saveAiSettings({ rate, prices }: AiSettings): Promise<void> {
  const data = { dollarRate: rate, aiPrices: JSON.stringify(prices) };
  await platformDb().platformSettings.upsert({ where: { id: "plataforma" }, create: { id: "plataforma", ...data }, update: data });
}

export type Consumption = {
  accounts: { total: number; staff: number; linked: number };
  /** Pessoas que entraram desde o dia 1º deste mês. */
  entered: number;
  usage: (AiUse & { month: string })[];
};

/** Só contagens: quantas contas e quanto de IA. Nenhum nome e nenhum registro saem do banco do município. */
export async function municipalityConsumption(dbName: string, months: string[], now: Date = new Date()): Promise<Consumption | null> {
  const prisma = municipalityDb(dbName);
  try {
    const [roles, entered, usage] = await Promise.all([
      prisma.user.groupBy({ by: ["role"], where: { deactivatedAt: null }, _count: { _all: true } }),
      prisma.user.count({ where: { deactivatedAt: null, lastLoginAt: { gte: monthStart(monthIndex(now)) } } }),
      prisma.aiUsage.findMany({ where: { month: { in: months } }, select: { month: true, model: true, calls: true, inputTokens: true, cacheReadTokens: true, cacheWriteTokens: true, outputTokens: true }, orderBy: { model: "asc" } }),
    ]);
    const count = (linked: boolean) => roles.filter(({ role }) => (isRole(role) && isLinkedRole(role)) === linked).reduce((sum, item) => sum + item._count._all, 0);
    const [staff, linked] = [count(false), count(true)];
    return {
      accounts: { total: staff + linked, staff, linked },
      entered,
      usage: usage.map(({ inputTokens, cacheReadTokens, cacheWriteTokens, outputTokens, ...row }) => ({
        ...row, inputTokens: Number(inputTokens), cacheReadTokens: Number(cacheReadTokens), cacheWriteTokens: Number(cacheWriteTokens), outputTokens: Number(outputTokens),
      })),
    };
  } catch (error) {
    console.error(`[consumo] ${dbName}:`, error instanceof Error ? error.message.split("\n").at(-1) : error);
    return null;
  }
}

/** O uso da IA num mês, com o custo estimado. */
export function monthUsage(consumption: Consumption, month: string, prices: PriceList) {
  const rows = consumption.usage.filter((row) => row.month === month);
  return { ...sumUsage(rows), ...estimateCost(rows, prices), rows };
}
