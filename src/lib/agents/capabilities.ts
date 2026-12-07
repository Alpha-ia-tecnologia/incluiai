import { studentConsent } from "../consent";
import { claudeSettings, deepseekSettings, openaiSettings } from "../env-config";
import { currentTenant } from "../prisma";
import type { AiProviders } from "./ai-status";

/** Os serviços ligados no servidor (a chave está no ambiente), antes do plano do município. */
export function configuredProviders(): AiProviders {
  return {
    claude: Boolean(claudeSettings().apiKey),
    // A DeepSeek processa e guarda dados na China (LGPD): só entra com DEEPSEEK_ENABLED=1.
    deepseek: Boolean(deepseekSettings().apiKey) && deepseekSettings().enabled,
    openai: Boolean(openaiSettings().apiKey),
  };
}

/** No modo de vários municípios, o plano de cada um tem ou não tem IA (painel da plataforma). */
export async function aiInPlan(): Promise<boolean> {
  const tenant = await currentTenant();
  return tenant.kind !== "municipio" || (tenant.municipality?.aiEnabled ?? false);
}

/** Os serviços que este município usa: ligados no servidor e com a IA no plano. */
export async function aiProviders(): Promise<AiProviders> {
  return (await aiInPlan()) ? configuredProviders() : { claude: false, deepseek: false, openai: false };
}

export async function isAIEnabled() {
  const { claude, deepseek } = await aiProviders();
  return claude || deepseek;
}
// Foto, PDF, laudo e logo: a DeepSeek não lê arquivos, e laudo de saúde não vai à DeepSeek (LGPD).
export const canReadFiles = async () => (await aiProviders()).claude;
export const isAssistantEnabled = async () => (await aiProviders()).claude;
export const isImageGenerationEnabled = async () => (await aiProviders()).openai;

export type AiNeed = "text" | "files";
export type AiGate = "liberada" | "desligada" | "sem_autorizacao";

const configuredFor = (need: AiNeed) => (need === "files" ? canReadFiles() : isAIEnabled());

export async function aiGate(need: AiNeed, studentId?: string | null): Promise<AiGate> {
  if (!(await configuredFor(need))) return "desligada";
  if (studentId && !(await studentConsent(studentId)).aiUse) return "sem_autorizacao";
  return "liberada";
}

export async function studentAI(studentId: string) {
  const [consent, providers] = await Promise.all([studentConsent(studentId).then(({ aiUse }) => aiUse), aiProviders()]);
  const text = providers.claude || providers.deepseek;
  return {
    text: consent && text,
    files: consent && providers.claude,
    images: consent && providers.openai,
    waitingConsent: { text: !consent && text, files: !consent && providers.claude },
  };
}
