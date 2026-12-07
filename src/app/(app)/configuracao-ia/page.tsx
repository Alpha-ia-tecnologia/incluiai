import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Check, ShieldCheck, UserCheck } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { aiInPlan, aiProviders } from "@/lib/agents/capabilities";
import { claudeSettings, deepseekSettings, openaiSettings } from "@/lib/env-config";
import { Assurances, HowToRead } from "@/components/explain";
import { SettingsFrame } from "@/components/settings-frame";
import { StatusPill } from "@/components/viz/charts";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Serviços de IA" };

export default async function AiSettingsPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "configureAi")) redirect("/");

  const [active, inPlan] = await Promise.all([aiProviders(), aiInPlan()]);
  // À vista, o serviço pelo que faz; fornecedor e modelo ficam para a equipe técnica.
  const services = [
    { key: "claude", purpose: "Planos, atividades, assistente e leitura de arquivos", vendor: "Claude (Anthropic)", model: claudeSettings().model, active: active.claude, note: null },
    {
      key: "deepseek", purpose: "Reserva, quando o serviço principal falha", vendor: "DeepSeek", model: deepseekSettings().model, active: active.deepseek,
      note: "Guarda os dados fora do Brasil (LGPD): só entra se for ligada de propósito, e cada envio aparece no histórico de acessos que a família vê.",
    },
    { key: "openai", purpose: "Imagens de apoio", vendor: "OpenAI", model: openaiSettings().imageModel, active: active.openai, note: null },
  ];

  return (
    <SettingsFrame role={user.role} current="ia">
      <section aria-labelledby="servicos-titulo" className="ui-card max-w-3xl">
        <h2 id="servicos-titulo" className="text-xl font-medium tracking-tight">Serviços de IA</h2>
        <p className="mt-1 text-sm text-ink-soft">{inPlan ? "O que está ligado. Para ligar ou desligar um serviço, fale com a equipe técnica." : "O plano deste município não inclui a inteligência artificial. Para incluir, fale com quem administra a plataforma."}</p>
        <ul className="mt-2 divide-y divide-line">
          {services.map((service) => (
            <li key={service.key} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-4">
              <div className="min-w-0 flex-1 basis-64">
                <p className="font-medium text-ink">{service.purpose}</p>
                {service.note ? <p className="mt-1.5 text-sm text-ink-soft">{service.note}</p> : null}
              </div>
              {service.active ? <StatusPill tone="good"><Check size={12} strokeWidth={3} aria-hidden /> Ligado</StatusPill> : <StatusPill tone="neutral">Desligado</StatusPill>}
            </li>
          ))}
        </ul>
        <Assurances className="mt-3" label="Cuidados com a IA" items={[{ icon: UserCheck, text: "A IA propõe, o professor decide" }, { icon: ShieldCheck, text: "Dados pessoais saem como marcadores" }]} />
        <HowToRead summary="Para a equipe técnica" className="mt-3">
          <ul className="list-disc space-y-1 pl-5">
            {services.map((service) => <li key={service.key}>{service.purpose}: {service.vendor}{service.active ? `, modelo ${service.model}` : ", desligado"}.</li>)}
            <li><code>ANTHROPIC_API_KEY</code> liga o Claude (modelo em <code>ANTHROPIC_MODEL</code>).</li>
            <li><code>DEEPSEEK_API_KEY</code> com <code>DEEPSEEK_ENABLED=1</code> liga a reserva; a chave sozinha não basta.</li>
            <li><code>OPENAI_API_KEY</code> liga as imagens de apoio.</li>
          </ul>
        </HowToRead>
      </section>
    </SettingsFrame>
  );
}
