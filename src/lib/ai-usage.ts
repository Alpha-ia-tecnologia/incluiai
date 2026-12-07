import { db } from "./prisma";
import { usageMonth } from "./ai-usage-core";

type Tokens = { input?: number | null; cacheRead?: number | null; cacheWrite?: number | null; output?: number | null };

/**
 * Soma um pedido de IA ao consumo do mês, no banco de quem pediu: só o modelo e as contagens,
 * nada do que foi perguntado. Se não der para somar, a resposta da IA segue o caminho dela.
 */
export async function recordAiUse(model: string, { input, cacheRead, cacheWrite, output }: Tokens): Promise<void> {
  const tokens = { inputTokens: input ?? 0, cacheReadTokens: cacheRead ?? 0, cacheWriteTokens: cacheWrite ?? 0, outputTokens: output ?? 0 };
  try {
    const prisma = await db();
    const month = usageMonth();
    await prisma.aiUsage.upsert({
      where: { month_model: { month, model } },
      create: { month, model, calls: 1, ...tokens },
      update: {
        calls: { increment: 1 },
        inputTokens: { increment: tokens.inputTokens },
        cacheReadTokens: { increment: tokens.cacheReadTokens },
        cacheWriteTokens: { increment: tokens.cacheWriteTokens },
        outputTokens: { increment: tokens.outputTokens },
      },
    });
  } catch (error) {
    console.error("[uso da IA] não foi possível somar o pedido:", error);
  }
}
