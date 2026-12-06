import type { FunctionalProfile, Objective, Student } from "@prisma/client";
import { applicableRules, type AdaptationRule } from "./rules.ts";
import { firstName as firstNameOf, readList, writeList } from "./format.ts";
import { supportLadder } from "./support-ladder.ts";
import { stepLevels } from "./objective-step.ts";
import { HOME_MAX_MINUTES, studentAdaptations, type ActivityContext } from "./pedagogy-rules.ts";

export interface ActivityCard {
  title: string;
  context: ActivityContext;
  durationMinutes: number;
  materials: string[];
  steps: string[];
  responseForm: string;
  adaptations: { text: string; rule: string }[];
  supportBelow: string;
  supportTarget: string;
  supportAbove: string;
  successCriterion: string;
  planB: string;
  classParticipation?: string;
  reviewNotes?: string[];
  source: "regras" | "ia";
}

export interface EngineInput {
  student: Student;
  profile: FunctionalProfile;
  objective: Objective;
  lessonTopic?: string;
  /** Trocar uma sugestão sem IA: a variante alterna o formato da atividade e, a cada dois, o interesse. */
  variant?: number;
}

function responseFormFor(profile: FunctionalProfile): string {
  const c = profile.expressiveChannel;
  if (c === "olhar_acionador") return "Olhar dirigido ou acionador (varredura entre opções)";
  if (c.startsWith("caa")) return "Apontar, entregar cartão ou indicar na prancha de comunicação";
  if (c === "libras") return "Resposta em Libras ou apontar";
  if (c === "gestos" || c === "vocalizacoes") return "Gesto, vocalização ou escolha entre 2 opções";
  return "Fala, escrita ou apontar";
}

function durationFor(profile: FunctionalProfile): number {
  const t = profile.taskToleranceMinutes;
  if (t <= 0) return 15;
  return Math.min(Math.max(t - 1, 4), 25);
}

function adaptationsFrom(rules: AdaptationRule[]): { text: string; rule: string }[] {
  return studentAdaptations(rules).map((r) => ({ text: r.then, rule: r.id }));
}

export function activityRow(card: ActivityCard) {
  return {
    title: card.title,
    context: card.context,
    durationMinutes: card.durationMinutes,
    materials: writeList(card.materials),
    steps: writeList(card.steps),
    responseForm: card.responseForm,
    adaptations: JSON.stringify(card.adaptations),
    supportBelow: card.supportBelow,
    supportTarget: card.supportTarget,
    supportAbove: card.supportAbove,
    successCriterion: card.successCriterion,
    planB: card.planB,
    classParticipation: card.classParticipation ?? null,
    reviewNotes: card.reviewNotes?.length ? writeList(card.reviewNotes) : null,
    status: "sugerida",
    source: card.source,
  };
}

export function generateActivityCards(input: EngineInput): ActivityCard[] {
  const { student, profile, objective, lessonTopic } = input;
  const variant = Math.max(0, Math.floor(input.variant ?? 0));
  const firstName = firstNameOf(student.name);
  const interests = readList(profile.interests);
  const interest = interests.length ? interests[Math.floor(variant / 2) % interests.length] : "tema preferido do estudante";
  const rules = applicableRules(profile);
  const adaptations = adaptationsFrom(rules);
  const responseForm = responseFormFor(profile);
  const duration = durationFor(profile);
  // Os degraus partem do degrau de trabalho (o que os registros indicaram) e miram o próximo, não a meta final.
  const levels = stepLevels(objective);
  const ladder = supportLadder({ currentSupport: levels.step, targetSupport: levels.aim }, interest);
  const topic = lessonTopic?.trim() || "o conteúdo da aula da turma";
  const shortPause = profile.taskToleranceMinutes > 0 && profile.taskToleranceMinutes < 10;
  const goal = objective.action;

  const common: ActivityCard = {
    title: `${topic[0].toUpperCase()}${topic.slice(1)} com âncora em ${interest}`,
    context: "sala_comum",
    durationMinutes: duration,
    materials: [
      "Material da própria aula da turma",
      `Cartões ou itens visuais do tema "${interest}"`,
      profile.expressiveChannel.startsWith("caa") ? "Prancha de comunicação do estudante" : "Quadro de apoio visual",
    ],
    steps: [
      `Apresente ${topic} para a turma toda, como de costume.`,
      `Entregue a ${firstName} a mesma tarefa com o corpus do tema "${interest}".`,
      "Dê um comando por vez, aguardando a resposta.",
      `Registre a resposta pela forma aceita: ${responseForm.toLowerCase()}.`,
      shortPause ? "Ofereça pausa breve ao fim do bloco e retome." : "Acompanhe e reduza o apoio conforme a resposta.",
    ],
    responseForm,
    adaptations,
    supportBelow: ladder.below,
    supportTarget: ladder.target,
    supportAbove: ladder.above,
    successCriterion: objective.criterion,
    planB: `Se houver recusa, ofereça escolha entre duas formas de fazer a mesma tarefa e convide um colega mediador. Não retire ${firstName} da atividade da turma.`,
    classParticipation: `A turma inteira usa a mesma dinâmica; o tema "${interest}" entra como variação para todos (Desenho Universal para a Aprendizagem), sem tarefa separada para ${firstName}.`,
    source: "regras",
  };

  const aee: ActivityCard = {
    title: `Treino estruturado: ${goal}`,
    context: "aee",
    durationMinutes: Math.min(duration, 20),
    materials: [
      `Fichas ou miniaturas do tema "${interest}"`,
      "Material concreto manipulável",
      "Cronômetro visual ou ampulheta",
    ],
    steps: [
      `Retome o objetivo com ${firstName}: ${goal}.`,
      `Estruture blocos de ${shortPause ? Math.max(3, Math.floor(duration / 2)) : duration} minutos com pausa entre eles.`,
      `Use o tema "${interest}" como reforço a cada acerto.`,
      "Modele a resposta uma vez e reduza o modelo nas tentativas seguintes.",
      "Anote o nível de apoio usado em cada tentativa.",
    ],
    responseForm,
    adaptations,
    supportBelow: ladder.below,
    supportTarget: ladder.target,
    supportAbove: ladder.above,
    successCriterion: objective.criterion,
    planB: "Se houver desregulação, use a estratégia de acalmar registrada no perfil e retome com o bloco mais curto.",
    source: "regras",
  };

  const home: ActivityCard = {
    title: `Em casa: ${goal} na rotina da família`,
    context: "casa",
    durationMinutes: Math.min(duration, HOME_MAX_MINUTES),
    materials: [
      "Objetos da própria casa (sem material comprado)",
      `Itens que remetam a "${interest}"`,
    ],
    steps: [
      `Escolha um momento tranquilo da rotina (banho, refeição ou brincadeira).`,
      `Proponha a ${firstName} uma versão simples da tarefa: ${goal}.`,
      "Comemore cada tentativa, mesmo com ajuda.",
      "Registre no portal da família o que funcionou.",
    ],
    responseForm,
    adaptations: adaptations.slice(0, 2),
    supportBelow: ladder.below,
    supportTarget: ladder.target,
    supportAbove: ladder.above,
    successCriterion: "Participar da proposta ao menos 2 vezes na semana",
    planB: "Se a criança não quiser, encerre sem insistência e tente em outro momento do dia.",
    source: "regras",
  };

  if (variant % 2 === 0) return [common, aee, home];

  // Outro formato no mesmo lugar, com o mesmo objetivo, a mesma forma de resposta e os mesmos degraus de apoio.
  return [
    {
      ...common,
      title: `${topic[0].toUpperCase()}${topic.slice(1)} em dupla com um colega`,
      materials: [common.materials[0], "Cartões com a vez de cada um (mostra e responde)", common.materials[2]],
      steps: [
        `Apresente ${topic} para a turma toda, como de costume.`,
        `Forme duplas na turma; ${firstName} faz par com um colega de confiança.`,
        "Dê a cada dupla a mesma tarefa: um mostra, o outro responde, e depois trocam.",
        `Aceite a resposta de ${firstName} pela forma combinada: ${responseForm.toLowerCase()}.`,
        "Circule entre as duplas e reduza o apoio conforme a resposta.",
      ],
      planB: `Se a dupla não funcionar, troque o par ou forme um trio perto de você. Não retire ${firstName} da atividade da turma.`,
      classParticipation: `A turma toda trabalha em duplas, com a vez de cada um; o tema "${interest}" entra como exemplo para todos, sem tarefa separada para ${firstName}.`,
    },
    {
      ...aee,
      title: `Jogo de turnos: ${goal}`,
      materials: ["Trilha simples desenhada em papel", `Fichas do tema "${interest}"`, "Cronômetro visual ou ampulheta"],
      steps: [
        `Combine as regras do jogo com ${firstName}, com apoio visual.`,
        `Alterne a vez: você mostra, ${firstName} responde.`,
        `A cada acerto, ${firstName} avança uma casa na trilha.`,
        "Diminua a ajuda depois de dois acertos seguidos.",
        "Anote o nível de apoio usado em cada rodada.",
      ],
    },
    {
      ...home,
      title: `Em casa: ${goal} numa brincadeira`,
      materials: ["Brinquedos e objetos que a família já tem", `Itens que lembrem "${interest}"`],
      steps: [
        `Escolha uma brincadeira de que ${firstName} já gosta.`,
        `Encaixe na brincadeira uma versão simples da tarefa: ${goal}.`,
        `Faça junto uma vez e depois deixe ${firstName} tentar.`,
        "Registre no portal da família o que funcionou.",
      ],
    },
  ];
}

/**
 * Trocar uma sugestão sem IA: a primeira variante cujo nome ainda não foi sugerido para aquele lugar.
 * Esgotados os formatos e os interesses, volta à primeira variante.
 */
export function replacementCard(input: EngineInput, context: ActivityContext, suggested: readonly string[]): ActivityCard {
  const cardOf = (variant: number) => generateActivityCards({ ...input, variant }).find((card) => card.context === context)!;
  const tries = 2 * Math.max(1, readList(input.profile.interests).length);
  for (let variant = 1; variant <= tries; variant += 1) {
    const card = cardOf(variant);
    if (!suggested.includes(card.title)) return card;
  }
  return cardOf(1);
}
