// Contas demoradas (os números do Painel) guardadas por alguns minutos na memória do servidor.

type GetOptions<T> = {
  /** A resposta guardada só vale se a conta começou depois deste momento (a pessoa acabou de gravar algo). */
  notBefore?: number;
  /** Decide, com a resposta pronta, se vale a pena guardar. */
  keep?: (value: T) => boolean;
};

export function createResultCache<T>({ ttlMs, max, clock = Date.now }: { ttlMs: number; max: number; clock?: () => number }) {
  const entries = new Map<string, { startedAt: number; value: Promise<T> }>();

  return {
    get(key: string, load: () => Promise<T>, { notBefore = 0, keep = () => true }: GetOptions<T> = {}): Promise<T> {
      const known = entries.get(key);
      if (known && clock() - known.startedAt < ttlMs && known.startedAt > notBefore) return known.value;

      const entry = { startedAt: clock(), value: load() };
      const forget = () => {
        if (entries.get(key) === entry) entries.delete(key);
      };
      entries.delete(key);
      entries.set(key, entry);
      // Da mais antiga à mais nova: para na primeira que ainda vale.
      for (const [other, saved] of entries) {
        if (entry.startedAt - saved.startedAt < ttlMs) break;
        entries.delete(other);
      }
      if (entries.size > max) entries.delete(entries.keys().next().value!);
      entry.value.then((value) => {
        if (!keep(value)) forget();
      }, forget);
      return entry.value;
    },
    size: () => entries.size,
  };
}

/** Quando cada pessoa gravou pela última vez: quem muda um dado vê o número novo na hora. */
export function createWriteMarks({ keepMs, clock = Date.now }: { keepMs: number; clock?: () => number }) {
  const marks = new Map<string, number>();
  return {
    note(id: string) {
      const now = clock();
      marks.delete(id);
      marks.set(id, now);
      // Da mais antiga à mais nova: para na primeira que ainda vale.
      for (const [other, at] of marks) {
        if (now - at <= keepMs) break;
        marks.delete(other);
      }
    },
    last: (id: string) => marks.get(id) ?? 0,
  };
}
