"use server";

import { revalidatePath } from "next/cache";
import { runAction } from "@/lib/server-action";

/** Refaz os números guardados: a ação conta como gravação de quem pediu (src/lib/own-writes.ts). */
export async function refreshPanel(): Promise<void> {
  await runAction(async () => revalidatePath("/painel"));
}
