import { createWriteMarks } from "./result-cache";
import { panelCacheSeconds } from "./env-config";

// No globalThis: a página e a ação podem vir de pacotes diferentes do build, no mesmo servidor.
const globalForWrites = globalThis as unknown as { ownWrites?: ReturnType<typeof createWriteMarks> };
const marks = () => (globalForWrites.ownWrites ??= createWriteMarks({ keepMs: panelCacheSeconds() * 1000 }));

/** A pessoa gravou algo agora: os números guardados antes disso não servem para ela. */
export const noteWriteBy = (userId: string) => marks().note(userId);
export const lastWriteOf = (userId: string) => marks().last(userId);
