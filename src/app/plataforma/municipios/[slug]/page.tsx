import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ExternalLink, Pause, Play, Sparkles } from "lucide-react";
import { requirePlatformUser } from "@/lib/auth";
import { platformDb } from "@/lib/prisma";
import { addressOf, versioned } from "@/lib/tenant";
import { STATUS_LABELS, STATUS_TONES, type MunicipalityStatus } from "@/lib/tenancy-core";
import { formatDate } from "@/lib/dates";
import { aiSettings, monthUsage, municipalityConsumption } from "@/lib/consumption";
import { lastMonths, moneyText, monthLabel } from "@/lib/ai-usage-core";
import { plural } from "@/lib/format";
import { changeMunicipalityPlan, changeMunicipalityStatus } from "@/actions/platform";
import { ActionForm } from "@/components/action-form";
import { Badge, Card, PageHero, SectionTitle } from "@/components/ui";
import { PendingButton } from "@/components/pending-button";
import { BUTTON_CLS, inputCls, labelCls, linkCls } from "@/components/form-styles";
import { MunicipalityEditForm, RetryProvisioningForm } from "@/components/plataforma/municipality-edit";
import { SecretariaAccessForm } from "@/components/plataforma/secretaria-access";

const dateTime = (date: Date) => date.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });

export const metadata: Metadata = { title: "Município" };

export default async function MunicipalityPage({ params }: { params: Promise<{ slug: string }> }) {
  await requirePlatformUser();
  const { slug } = await params;
  const municipality = await platformDb().municipality.findUnique({
    where: { slug },
    select: {
      id: true, slug: true, name: true, uf: true, networkName: true, dbName: true, status: true, provisionError: true,
      primaryColor: true, menuColor: true, colorSource: true, logoType: true, aiEnabled: true, createdAt: true, updatedAt: true,
      events: { orderBy: { createdAt: "desc" }, take: 50, select: { id: true, actorName: true, action: true, detail: true, createdAt: true } },
    },
  });
  if (!municipality) notFound();
  const status = municipality.status as MunicipalityStatus;
  const address = await addressOf(municipality.slug);
  const waiting = status === "falhou" || status === "provisionando";
  const now = new Date();
  const months = lastMonths(now, 6);
  const [consumption, settings] = waiting ? [null, null] : await Promise.all([municipalityConsumption(municipality.dbName, months, now), aiSettings()]);

  return (
    <>
      <Link href="/plataforma" className={`mb-4 inline-flex min-h-11 items-center gap-2 text-sm ${linkCls}`}><ArrowLeft size={16} aria-hidden /> Municípios</Link>
      <PageHero
        eyebrow={<Badge tone={STATUS_TONES[status] ?? "neutral"}>{STATUS_LABELS[status] ?? status}</Badge>}
        title={`${municipality.name} (${municipality.uf})`}
        lede={<>Cadastrado em {formatDate(municipality.createdAt)}. Banco <span className="font-mono">{municipality.dbName}</span>.</>}
        character="planning"
        actions={status === "ativo" ? <a href={address} className={BUTTON_CLS.primary}>Abrir {address.replace(/^https?:\/\//, "")} <ExternalLink size={16} aria-hidden /></a> : null}
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)]">
        <div className="grid min-w-0 content-start gap-6">
          {waiting ? (
            <Card>
              <SectionTitle>Preparação do ambiente</SectionTitle>
              <p className="mb-4 text-sm leading-relaxed text-ink-soft">
                {status === "falhou"
                  ? "A última tentativa de preparar o banco não terminou. O motivo está abaixo; depois de corrigir (por exemplo, a permissão para criar bancos), tente de novo."
                  : "O ambiente está sendo preparado. Se a preparação foi interrompida (o servidor reiniciou no meio), tente de novo."}
              </p>
              {municipality.provisionError ? <p className="mb-4 break-words rounded-xl bg-coral-soft px-4 py-3 font-mono text-xs text-ink">{municipality.provisionError}</p> : null}
              <RetryProvisioningForm slug={municipality.slug} address={address} />
            </Card>
          ) : null}

          <Card>
            <SectionTitle>Cadastro e marca</SectionTitle>
            <MunicipalityEditForm
              defaults={{
                slug: municipality.slug, name: municipality.name, uf: municipality.uf, networkName: municipality.networkName,
                primaryColor: municipality.primaryColor, menuColor: municipality.menuColor, colorSource: municipality.colorSource,
                logoUrl: municipality.logoType ? versioned(`/plataforma/municipios/${municipality.slug}/logo`, municipality.updatedAt) : null,
              }}
            />
          </Card>
        </div>

        <div className="grid min-w-0 content-start gap-6">
          {!waiting ? <ConsumptionCard consumption={consumption} settings={settings} months={months} /> : null}
          {!waiting ? (
            <Card>
              <SectionTitle>Inteligência artificial</SectionTitle>
              <p className="mb-4 text-sm leading-relaxed text-ink-soft">
                {municipality.aiEnabled
                  ? "O plano inclui a IA: propostas de plano, atividades e materiais, leitura de arquivos e o assistente."
                  : "O plano não inclui a IA: as propostas saem das regras da plataforma, e o assistente fica desligado."}
              </p>
              <ActionForm action={changeMunicipalityPlan.bind(null, municipality.slug, !municipality.aiEnabled)}>
                <PendingButton className={municipality.aiEnabled ? BUTTON_CLS.quiet : BUTTON_CLS.secondary} pendingText="Salvando…"><Sparkles size={16} aria-hidden /> {municipality.aiEnabled ? "Tirar a IA do plano" : "Incluir a IA no plano"}</PendingButton>
              </ActionForm>
            </Card>
          ) : null}
          {status === "ativo" ? (
            <Card>
              <SectionTitle>Novo acesso da Secretaria</SectionTitle>
              <SecretariaAccessForm slug={municipality.slug} />
            </Card>
          ) : null}

          {status === "ativo" || status === "suspenso" ? (
            <Card>
              <SectionTitle>Acesso ao endereço</SectionTitle>
              {status === "ativo" ? (
                <form action={changeMunicipalityStatus} className="grid gap-3">
                  <input type="hidden" name="slug" value={municipality.slug} />
                  <input type="hidden" name="status" value="suspenso" />
                  <p className="text-sm leading-relaxed text-ink-soft">Suspender fecha o endereço do município para todos, na hora. Os registros continuam guardados e o acesso volta ao reativar.</p>
                  <div>
                    <label htmlFor="motivo-suspensao" className={labelCls}>Motivo (fica no histórico)</label>
                    <input id="motivo-suspensao" name="reason" maxLength={300} autoComplete="off" className={inputCls} />
                  </div>
                  <div><PendingButton className={BUTTON_CLS.danger} pendingText="Suspendendo…"><Pause size={16} aria-hidden /> Suspender o acesso</PendingButton></div>
                </form>
              ) : (
                <form action={changeMunicipalityStatus} className="grid gap-3">
                  <input type="hidden" name="slug" value={municipality.slug} />
                  <input type="hidden" name="status" value="ativo" />
                  <p className="text-sm leading-relaxed text-ink-soft">O endereço está fechado. Ao reativar, as pessoas voltam a entrar com as contas de sempre.</p>
                  <div><PendingButton className={BUTTON_CLS.primary} pendingText="Reativando…"><Play size={16} aria-hidden /> Reativar o acesso</PendingButton></div>
                </form>
              )}
            </Card>
          ) : null}

          <Card>
            <SectionTitle>Histórico</SectionTitle>
            {municipality.events.length ? (
              <ol className="grid gap-3">
                {municipality.events.map((event) => (
                  <li key={event.id} className="min-w-0 border-b border-line pb-3 last:border-0 last:pb-0">
                    <p className="text-sm text-ink"><strong className="font-medium">{event.actorName}</strong> {event.action}</p>
                    {event.detail ? <p className="mt-1 break-words text-xs leading-relaxed text-ink-soft">{event.detail}</p> : null}
                    <p className="mt-1 text-xs text-ink-soft">{dateTime(event.createdAt)}</p>
                  </li>
                ))}
              </ol>
            ) : <p className="text-sm text-ink-soft">Nada registrado ainda.</p>}
          </Card>
        </div>
      </div>
    </>
  );
}

function ConsumptionCard({ consumption, settings, months }: { consumption: Awaited<ReturnType<typeof municipalityConsumption>>; settings: Awaited<ReturnType<typeof aiSettings>> | null; months: string[] }) {
  if (!consumption || !settings) {
    return (
      <Card>
        <SectionTitle>Consumo</SectionTitle>
        <p className="text-sm leading-relaxed text-ink-soft">O banco deste município não respondeu agora. Atualize a página em instantes.</p>
      </Card>
    );
  }
  const { accounts, entered } = consumption;
  const used = months.map((month) => ({ month, ...monthUsage(consumption, month, settings.prices) })).filter((item, index) => index === 0 || item.calls > 0);
  return (
    <Card>
      <SectionTitle>Consumo</SectionTitle>
      <dl className="grid grid-cols-2 gap-4">
        <div>
          <dt className="text-sm text-ink-soft">Contas ativas</dt>
          <dd className="font-display text-2xl font-bold tabular-nums text-ink">{accounts.total}</dd>
          <dd className="text-xs leading-relaxed text-ink-soft">{accounts.staff} da equipe, {accounts.linked} de famílias e terapeutas</dd>
        </div>
        <div>
          <dt className="text-sm text-ink-soft">Entraram no mês</dt>
          <dd className="font-display text-2xl font-bold tabular-nums text-ink">{entered}</dd>
          <dd className="text-xs leading-relaxed text-ink-soft">pessoas, em {monthLabel(months[0])}</dd>
        </div>
      </dl>
      <h3 className="mb-2 mt-5 text-sm font-medium text-ink">Uso da IA</h3>
      <ul className="divide-y divide-line border-t border-line">
        {used.map(({ month, calls, usd, unpriced }) => (
          <li key={month} className="flex flex-wrap items-baseline justify-between gap-x-3 py-2.5 text-sm">
            <span className="text-ink">{monthLabel(month)}</span>
            <span className="tabular-nums text-ink-soft">{plural(calls, "pedido", "pedidos")} · {moneyText(usd, settings.rate)}{unpriced.length ? " + sem preço" : ""}</span>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm"><Link href="/plataforma/consumo" className={linkCls}>Comparar os municípios</Link></p>
    </Card>
  );
}
