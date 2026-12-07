import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Mail, Phone } from "lucide-react";
import { NOMINAL_ACCESS_HOURS } from "@/lib/auth";
import { formatDate } from "@/lib/dates";
import { plural } from "@/lib/format";
import { networkName } from "@/lib/network";
import { isPlatformArea } from "@/lib/prisma";
import { privacySettings } from "@/lib/privacy";
import { currentBrand } from "@/lib/tenant";
import { linkCls } from "@/components/form-styles";
import { LoginBrand } from "@/components/login-brand";

export const metadata: Metadata = { title: "Aviso de privacidade" };

/** O aviso de privacidade da rede: aberto a qualquer pessoa, sem entrar na plataforma. */
export default async function PrivacyNoticePage() {
  if (await isPlatformArea()) notFound();
  const [brand, network, settings] = await Promise.all([currentBrand(), networkName(), privacySettings()]);
  const owner = network ?? brand?.name ?? "A Secretaria de Educação do município";
  return (
    <main className="min-h-screen bg-canvas p-3 sm:p-6 lg:p-8">
      <div className="mx-auto w-full max-w-[760px] rounded-3xl bg-paper px-5 py-6 shadow-frame sm:px-10 sm:py-9">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <LoginBrand brand={brand} />
          <Link href="/" className={`${linkCls} inline-flex min-h-11 items-center text-sm`}>Ir para a plataforma</Link>
        </div>
        <h1 className="mt-8 font-display text-3xl font-bold leading-tight tracking-tight text-ink">Aviso de privacidade</h1>
        <p className="mt-3 leading-relaxed text-ink">Como os dados dos estudantes são usados no acompanhamento da educação especial, conforme a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).</p>

        <div className="mt-8 grid gap-8">
          <Section id="responsavel" title="Quem cuida dos dados">
            <p>{owner} decide como os dados são usados e responde por eles. O IncluiEdu é a plataforma que guarda e organiza os dados para a rede, e não os usa para outra finalidade.</p>
          </Section>
          <Section id="dados" title="Quais dados">
            <ul className="list-disc space-y-1 pl-5">
              <li>Cadastro escolar: nome, nascimento, escola, turma, responsável e telefone.</li>
              <li>Acompanhamento: como o estudante aprende, estudo de caso, planos, registros de aula e atendimentos do AEE.</li>
              <li>Laudo ou relatório de saúde, se a família entregar. O atendimento não depende de laudo.</li>
              <li>Foto e contato de emergência, só com a autorização da família.</li>
            </ul>
          </Section>
          <Section id="finalidade" title="Para quê">
            <p>Para planejar e acompanhar o atendimento educacional especializado, que é dever do município, e para cumprir obrigações como o Censo Escolar. Para isso a lei não pede autorização (arts. 7º, 11 e 23). Sempre vale o melhor interesse da criança (art. 14).</p>
            <p>A família autoriza, ou não, o uso de inteligência artificial, a conexão com o terapeuta e a carteirinha digital. A resposta não muda o atendimento, e pode mudar a qualquer momento.</p>
          </Section>
          <Section id="acesso" title="Quem vê">
            <ul className="list-disc space-y-1 pl-5">
              <li>A equipe da escola do estudante, conforme a função de cada pessoa.</li>
              <li>A família, no portal dela.</li>
              <li>O terapeuta, só o que a família autorizar.</li>
              <li>A Secretaria vê números, sem nomes. Para abrir a ficha de um estudante, escreve o motivo; o acesso dura {NOMINAL_ACCESS_HOURS} horas e fica registrado.</li>
            </ul>
            <p>A família vê no portal quem acessou os dados e quando.</p>
          </Section>
          <Section id="ia" title="Inteligência artificial">
            <p>Só com a autorização da família. Antes do envio, nome, contatos e documentos viram marcadores. A equipe revisa cada sugestão, e nenhuma decisão é automática.</p>
          </Section>
          <Section id="guarda" title="Por quanto tempo">
            <p>{settings.guardYears ? `Enquanto o estudante for acompanhado e por mais ${plural(settings.guardYears, "ano", "anos")} depois da saída.` : "Enquanto o estudante for acompanhado e, depois da saída, pelo tempo que a lei manda guardar os documentos escolares."}</p>
          </Section>
          <Section id="direitos" title="O que a família pode pedir">
            <p>Uma cópia dos dados, a correção do que está errado e a eliminação do que não precisa mais ficar guardado. O pedido é feito no portal da família, em Privacidade, ou na escola. A resposta chega em até {plural(settings.requestDays, "dia", "dias")}.</p>
          </Section>
          {settings.privacyNotice ? <Section id="municipio" title="Informações do município"><p className="whitespace-pre-line">{settings.privacyNotice}</p></Section> : null}
          <Section id="encarregado" title="Com quem falar">
            {settings.dpoName ? (
              <>
                <p>Encarregado pelo tratamento de dados pessoais: <span className="font-medium">{settings.dpoName}</span></p>
                <ul className="grid gap-1">
                  {settings.dpoEmail ? <li className="flex items-center gap-2"><Mail size={16} aria-hidden className="shrink-0 text-ink-soft" /><a href={`mailto:${settings.dpoEmail}`} className={`${linkCls} inline-flex min-h-11 min-w-0 items-center break-all`}>{settings.dpoEmail}</a></li> : null}
                  {settings.dpoPhone ? <li className="flex min-h-11 items-center gap-2"><Phone size={16} aria-hidden className="shrink-0 text-ink-soft" />{settings.dpoPhone}</li> : null}
                </ul>
              </>
            ) : <p>Procure a escola do estudante ou a Secretaria de Educação.</p>}
          </Section>
        </div>
        {settings.at ? <p className="mt-8 border-t border-line pt-4 text-sm text-ink-soft">Atualizado em {formatDate(settings.at)}.</p> : null}
      </div>
    </main>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="min-w-0">
      <h2 id={id} className="text-xl font-medium tracking-tight text-ink">{title}</h2>
      <div className="mt-2 grid gap-3 leading-relaxed text-ink">{children}</div>
    </section>
  );
}
