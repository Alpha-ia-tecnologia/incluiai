export type NoticeKind = "material_aprovado" | "relatorio_validado" | "plano_revisado" | "checkin_respondido" | "terapeuta_relatorio" | "familia_conquista" | "atividade_casa_feita" | "estudante_recebido" | "termo_registrado"
  | "recado_escola" | "reuniao_marcada" | "reuniao_cancelada" | "recado_respondido" | "escola_respondeu"
  | "pedido_dados" | "pedido_respondido" | "pedido_orientacao" | "escola_testou" | "reuniao_registrada" | "combinado_seu";

export function noticeTitle(kind: NoticeKind, firstName: string): string {
  switch (kind) {
    case "material_aprovado": return `Novo material de apoio para usar em casa com ${firstName}`;
    case "relatorio_validado": return `O relatório do período de ${firstName} está disponível`;
    case "plano_revisado": return `A escola revisou o plano de ensino de ${firstName}`;
    case "checkin_respondido": return `A família de ${firstName} respondeu a pergunta da semana`;
    case "terapeuta_relatorio": return `Nova orientação do terapeuta para ${firstName}`;
    case "familia_conquista": return `A família de ${firstName} contou uma conquista de casa`;
    case "atividade_casa_feita": return `A família de ${firstName} fez a atividade de casa`;
    case "recado_escola": return `A escola deixou um recado sobre ${firstName}`;
    case "reuniao_marcada": return `A escola marcou uma reunião sobre ${firstName}`;
    case "reuniao_cancelada": return `A escola cancelou a reunião sobre ${firstName}`;
    case "recado_respondido": return `A família de ${firstName} respondeu ao recado da escola`;
    case "escola_respondeu": return `A escola respondeu o que vocês contaram sobre ${firstName}`;
    case "pedido_orientacao": return `A escola pediu uma orientação sobre ${firstName}`;
    case "escola_testou": return `A escola contou o que testou das orientações para ${firstName}`;
    case "reuniao_registrada": return `A escola registrou o que foi combinado sobre ${firstName}`;
    case "combinado_seu": return `Um combinado da reunião sobre ${firstName} ficou com você`;
    // Vai também à Secretaria, que não vê nomes.
    case "pedido_dados": return "Uma família fez um pedido sobre os dados do estudante";
    case "pedido_respondido": return `A escola respondeu o pedido sobre os dados de ${firstName}`;
    case "termo_registrado": return `A escola registrou o termo de autorização de ${firstName}`;
    case "estudante_recebido": return `${firstName} chegou à sua escola: complete a turma e o turno`;
  }
}

export function noticeEmail(appUrl: string): { subject: string; text: string } {
  const base = appUrl.replace(/\/$/, "");
  return {
    subject: "IncluiEdu: há uma novidade no acompanhamento",
    text: [
      "Olá!",
      "",
      "Há uma novidade no acompanhamento na plataforma IncluiEdu.",
      `Entre para ver: ${base}/avisos`,
      "",
      "Você recebe este e-mail porque escolheu ser avisado. Para parar, desligue em Avisos, na plataforma.",
    ].join("\n"),
  };
}

export const CHECKIN_OPTIONS = [
  "Dormiu bem",
  "Comeu bem",
  "Fez a atividade de casa",
  "Teve uma conquista",
  "Ficou mais calmo(a)",
  "Teve um dia difícil",
  "Teve mudança na rotina",
  "Falou da escola",
] as const;

export function cleanCheckIn(answers: readonly string[], note: string): { answers: string[]; note: string | null } | { error: string } {
  const chosen = [...new Set(answers.map((item) => item.trim()).filter(Boolean))].slice(0, 12).map((item) => item.slice(0, 80));
  const text = note.trim().slice(0, 1000);
  if (!chosen.length && !text) return { error: "Marque pelo menos uma opção ou escreva como foi a semana." };
  return { answers: chosen, note: text || null };
}
