import { formatDate } from "./dates.ts";

// Autorizações da família registradas pela escola, a partir do termo em papel assinado.
// A palavra da família no portal vale mais: depois dela, o papel não muda nada.

type ConsentLike = { aiUse: boolean; decidedVia: string; updatedAt: Date };

export type ConsentStatus = { key: "sem_decisao" | "autorizada" | "nao_autorizada"; kind: "todo" | "done" | "off"; label: string; detail: string };

export const viaText = (decidedVia: string) => (decidedVia === "papel" ? "no termo em papel" : "no portal");

export function consentStatus(consent: ConsentLike | null): ConsentStatus {
  if (!consent) return { key: "sem_decisao", kind: "todo", label: "Sem decisão", detail: "" };
  const detail = `${viaText(consent.decidedVia)}, em ${formatDate(consent.updatedAt)}`;
  return consent.aiUse
    ? { key: "autorizada", kind: "done", label: "IA autorizada", detail }
    : { key: "nao_autorizada", kind: "off", label: "IA não autorizada", detail };
}

export const consentTotals = (consents: ReadonlyArray<ConsentLike | null>) => ({
  total: consents.length,
  authorized: consents.filter((consent) => consent?.aiUse).length,
  undecided: consents.filter((consent) => !consent).length,
});

/** Por que a escola não pode registrar o termo agora; null quando pode. */
export function paperRefusal({ enabled, consent }: { enabled: boolean; consent: Pick<ConsentLike, "decidedVia"> | null }): string | null {
  if (!enabled) return "O registro do termo em papel ainda não foi liberado pela Secretaria.";
  if (consent && consent.decidedVia !== "papel") return "A família já decidiu pelo portal: só ela muda as autorizações, por lá.";
  return null;
}

/** O que o termo pergunta, com as mesmas palavras do portal. */
export const TERM_ITEMS = [
  { field: "aiUse", title: "Uso de inteligência artificial", text: "A escola pode pedir à inteligência artificial sugestões de plano, atividades e materiais para o estudante. Antes do envio, nome, contatos e documentos são trocados por marcadores, e a equipe da escola revisa cada sugestão." },
  { field: "therapistLink", title: "Conexão com o terapeuta", text: "O terapeuta que acompanha o estudante pode ver como ele aprende e enviar orientações para a escola. Ele não vê notas, diário nem dados administrativos." },
  { field: "card", title: "Carteirinha digital", text: "A escola pode fazer a carteirinha com foto, nome, escola e turma. O código só abre o acompanhamento para quem entra na plataforma com permissão." },
] as const;
export type TermField = (typeof TERM_ITEMS)[number]["field"];
