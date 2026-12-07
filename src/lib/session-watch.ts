import { SESSION_IDLE_MS, SESSION_TOUCH_MS, SESSION_WARN_MS } from "./session-times.ts";

/**
 * O fim da sessão visto do navegador: o que vier primeiro entre 2 horas sem uso e o limite de 8 horas;
 * no celular que a família pediu para lembrar, só os 30 dias.
 * Digitar renova a sessão; 5 minutos antes do fim, um aviso; depois, entrar de novo em outra aba
 * sem perder o que está na tela.
 */

/** Horários em milissegundos, no relógio do navegador. */
export type SessionClock = { expiresAt: number; lastSeenAt: number; remembered?: boolean };
export type SessionDeadline = { at: number; kind: "ociosa" | "limite" | "lembrada" };
export type SessionNotice = { kind: SessionDeadline["kind"] | "encerrada"; minutes: number; at: number };

export function sessionDeadline({ expiresAt, lastSeenAt, remembered }: SessionClock): SessionDeadline {
  if (remembered) return { at: expiresAt, kind: "lembrada" };
  const idle = lastSeenAt + SESSION_IDLE_MS;
  return expiresAt <= idle ? { at: expiresAt, kind: "limite" } : { at: idle, kind: "ociosa" };
}

/** O servidor manda os horários e o seu "agora"; a diferença para o relógio do navegador é descontada. */
export function toClientClock(server: SessionClock & { now: number }, clientNow: number): SessionClock {
  const offset = clientNow - server.now;
  return { expiresAt: server.expiresAt + offset, lastSeenAt: server.lastSeenAt + offset, remembered: Boolean(server.remembered) };
}

export function sessionNotice(deadline: SessionDeadline, now: number): SessionNotice | null {
  const left = deadline.at - now;
  if (left <= 0) return { kind: "encerrada", minutes: 0, at: deadline.at };
  if (left > SESSION_WARN_MS) return null;
  return { kind: deadline.kind, minutes: Math.ceil(left / 60000), at: deadline.at };
}

/** Digitar renova a sessão quando a última renovação conhecida tem 5 minutos ou mais. */
export const keepAliveDue = (lastSeenAt: number, now: number) => now - lastSeenAt >= SESSION_TOUCH_MS;

/** Abrir uma página ou salvar renova no servidor quando a última renovação tem 5 minutos: no pior caso, foi há 5. */
export const afterContact = (lastSeenAt: number, at: number) => Math.max(lastSeenAt, at - SESSION_TOUCH_MS);

export const SESSION_TEXT = {
  ociosa: (minutes: number) => `Sua sessão vai terminar em ${minutes} ${minutes === 1 ? "minuto" : "minutos"} por falta de uso.`,
  limite: (time: string) => `Sua sessão termina às ${time}, no limite de 8 horas seguidas. Salve o que está fazendo; depois, entre de novo para continuar daqui.`,
  lembrada: (time: string) => `Os 30 dias deste celular terminam às ${time}. Depois, entre de novo com a senha.`,
  encerrada: "Sua sessão terminou. O que está nesta tela continua aqui.",
  depois: "Depois de entrar, volte a esta aba para salvar.",
  continuar: "Continuar conectado",
  entrar: "Entrar de novo em outra aba",
  entendi: "Entendi",
} as const;

/** Evento do navegador para "o servidor acabou de ver a pessoa" (salvamento, envio de formulário). */
export const SESSION_CONTACT_EVENT = "incluiedu:sessao";

export type SessionReply = ({ estado: "valida" } & SessionClock & { now: number }) | { estado: "encerrada"; now: number };

const ASK_GAP_MS = 30 * 1000;
// O fim confirmado com o servidor; entre duas consultas, a conversão de relógio muda alguns milissegundos.
const SAME_DEADLINE_MS = 60 * 1000;
const near = (a: number | null, b: number) => a !== null && Math.abs(a - b) < SAME_DEADLINE_MS;
const sameNotice = (a: SessionNotice | null, b: SessionNotice | null) =>
  a === b || (a !== null && b !== null && a.kind === b.kind && a.minutes === b.minutes && near(a.at, b.at));

/**
 * O relógio do aviso, fora do React: o componente assina (useSyncExternalStore) e chama os
 * métodos nos eventos do navegador. `ask` consulta (GET, sem renovar) ou renova (POST) a sessão;
 * null quando a resposta não chegou.
 */
export function createSessionWatch({ ask, now }: { ask: (method: "GET" | "POST") => Promise<SessionReply | null>; now: () => number }) {
  let clock: SessionClock | null = null;
  let current = 0;
  let ended = false;
  let confirmed: number | null = null;
  let dismissed: number | null = null;
  let busy = false;
  let lastAsk = 0;
  let snapshot: SessionNotice | null = null;
  const listeners = new Set<() => void>();

  function compute(): SessionNotice | null {
    const deadline = clock ? sessionDeadline(clock) : null;
    if (ended) return { kind: "encerrada", minutes: 0, at: deadline?.at ?? current };
    if (!deadline || !current) return null;
    const pending = sessionNotice(deadline, current);
    if (!pending || !near(confirmed, deadline.at)) return null;
    return (pending.kind === "limite" || pending.kind === "lembrada") && near(dismissed, deadline.at) ? null : pending;
  }

  function emit() {
    const next = compute();
    if (sameNotice(next, snapshot)) return;
    snapshot = next;
    for (const listener of listeners) listener();
  }

  async function request(method: "GET" | "POST") {
    lastAsk = now();
    const reply = await ask(method);
    if (reply?.estado === "valida") {
      clock = toClientClock(reply, now());
      ended = false;
    } else if (reply) ended = true;
    emit();
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    getSnapshot: () => snapshot,
    start(server: SessionClock & { now: number }) {
      current = now();
      clock = toClientClock(server, current);
      emit();
    },
    /** A cada passo do relógio; perto do fim, confere uma vez com o servidor antes de avisar. */
    async tick() {
      current = now();
      const deadline = clock ? sessionDeadline(clock) : null;
      if (deadline && !ended && sessionNotice(deadline, current) && !near(confirmed, deadline.at)) {
        // Sem resposta, avisa com o que se sabe; se o servidor disser outro fim, ele vale.
        confirmed = deadline.at;
        return request("GET");
      }
      emit();
    },
    /** O servidor acabou de ver a pessoa (página aberta, formulário salvo). */
    contact() {
      if (clock) clock = { ...clock, lastSeenAt: afterContact(clock.lastSeenAt, now()) };
      emit();
    },
    async typing() {
      if (!clock || busy || ended || !keepAliveDue(clock.lastSeenAt, now())) return;
      busy = true;
      try {
        await request("POST");
      } finally {
        busy = false;
      }
    },
    keepAlive: () => request("POST"),
    /** De volta à aba: talvez a pessoa tenha entrado de novo em outra. */
    async back() {
      if (now() - lastAsk > ASK_GAP_MS || ended) return request("GET");
    },
    dismiss() {
      if (clock) dismissed = sessionDeadline(clock).at;
      emit();
    },
  };
}

export type SessionWatchStore = ReturnType<typeof createSessionWatch>;
