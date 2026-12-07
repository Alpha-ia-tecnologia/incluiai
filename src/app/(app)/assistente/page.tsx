import type { Metadata } from "next";
import { EyeOff, UserCheck } from "lucide-react";
import { Assurances } from "@/components/explain";
import { getCurrentUser } from "@/lib/auth";
import { isAssistantEnabled } from "@/lib/agents/capabilities";
import { getConversation, listConversations } from "@/lib/assistant/store";
import { suggestionsFor } from "@/lib/assistant/labels";
import { AssistantChat } from "@/components/assistant/assistant-chat";
import { PageHeader } from "@/components/ui";
import { CONVERSATION_PARAM } from "@/lib/assistant/catalog";
import { param, type SearchParams } from "@/lib/search-params";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Assistente" };

export default async function AssistantPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const c = param((await searchParams)[CONVERSATION_PARAM]);
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const [conversations, selected] = await Promise.all([listConversations(user.id), c ? getConversation(user, c) : Promise.resolve(null)]);

  return (
    <div className="mx-auto max-w-6xl">
      <PageHeader
        title="Assistente"
        lede="Dúvidas, propostas de plano e atividades, registro de aulas e o painel."
      >
        <Assurances
          label="Cuidados do assistente"
          items={[
            { icon: UserCheck, text: "Você confirma cada ação" },
            { icon: EyeOff, text: "Dados chegam à IA sem nomes" },
          ]}
        />
      </PageHeader>
      <AssistantChat layout="page" enabled={await isAssistantEnabled()} suggestions={suggestionsFor(user.role)} initial={selected} conversations={conversations} />
    </div>
  );
}
