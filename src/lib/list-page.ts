/** Listas longas aparecem aos poucos: as primeiras 100 e, a cada "Mostrar mais", outras 100. */
export const LIST_STEP = 100;
const LIST_MAX = 5000;

/** Quantos mostrar, pelo endereço (`?mostrar=200`). */
export function readShown(value: string): number {
  const wanted = /^\d+$/.test(value) ? Number(value) : LIST_STEP;
  return Math.min(Math.max(Math.ceil(wanted / LIST_STEP) * LIST_STEP, LIST_STEP), LIST_MAX);
}

export function listPage(total: number, wanted: number): { shown: number; more: { next: number; count: number } | null } {
  const shown = Math.min(total, wanted);
  return { shown, more: total > shown ? { next: wanted + LIST_STEP, count: Math.min(LIST_STEP, total - shown) } : null };
}
