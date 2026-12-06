import { NextResponse } from "next/server";
import { keepSessionAlive, sessionClock, type ServerSessionClock } from "@/lib/auth";
import { unavailableResponse } from "@/lib/tenant";

// O relógio da sessão para o aviso antes do fim (components/session-watch.tsx). Com o "agora" do servidor,
// o navegador desconta a diferença do próprio relógio.
function reply(clock: ServerSessionClock | null) {
  const body = clock ? { estado: "valida", ...clock } : { estado: "encerrada", now: Date.now() };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}

/** Consulta sem renovar: perguntar não conta como uso. */
export async function GET() {
  const unavailable = await unavailableResponse();
  if (unavailable) return unavailable;
  return reply(await sessionClock());
}

/** Renova: a pessoa está digitando ou pediu para continuar conectada. */
export async function POST() {
  const unavailable = await unavailableResponse();
  if (unavailable) return unavailable;
  return reply(await keepSessionAlive());
}
