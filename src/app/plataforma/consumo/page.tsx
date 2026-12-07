import type { Metadata } from "next";
import Link from "next/link";
import { Info } from "lucide-react";
import { requirePlatformUser } from "@/lib/auth";
import { platformDb } from "@/lib/prisma";
import { aiSettings, monthUsage, municipalityConsumption } from "@/lib/consumption";
import { claudeSettings, deepseekSettings, openaiSettings } from "@/lib/env-config";
import { configuredProviders } from "@/lib/agents/capabilities";
import { defaultPrice, lastMonths, modelName, moneyText, monthLabel } from "@/lib/ai-usage-core";
import { param, type SearchParams } from "@/lib/search-params";
import type { MunicipalityStatus } from "@/lib/tenancy-core";
import { ButtonLink, Card, EmptyState, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";
import { DataBoard, StatTile } from "@/components/viz/cards";
import { NumbersTable } from "@/components/viz/numbers-table";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { inputBoxCls } from "@/components/form-styles";
import { PricesForm } from "@/components/plataforma/prices-form";

export const metadata: Metadata = { title: "Consumo" };

const MONTHS_SHOWN = 6;
const OPEN: MunicipalityStatus[] = ["ativo", "suspenso"];
const whole = (value: number) => value.toLocaleString("pt-BR");

/** Os modelos que entram na conta: os já usados e os ligados hoje no servidor. */
function pricedModels(used: string[]): string[] {
  const providers = configuredProviders();
  const configured = [
    ...(providers.claude ? [claudeSettings().model, claudeSettings().assistantModel] : []),
    ...(providers.deepseek ? [deepseekSettings().model] : []),
    ...(providers.openai ? [openaiSettings().imageModel] : []),
  ];
  return [...new Set([...used, ...configured].map(modelName))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export default async function ConsumptionPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  await requirePlatformUser();
  const now = new Date();
  const months = lastMonths(now, MONTHS_SHOWN);
  const wanted = param((await searchParams).mes);
  const month = months.includes(wanted) ? wanted : months[0];
  const current = month === months[0];
  const [municipalities, settings] = await Promise.all([
    platformDb().municipality.findMany({ where: { status: { in: OPEN } }, select: { slug: true, name: true, uf: true, dbName: true, status: true, aiEnabled: true }, orderBy: { name: "asc" } }),
    aiSettings(),
  ]);
  const rows = await Promise.all(municipalities.map(async (municipality) => {
    const consumption = await municipalityConsumption(municipality.dbName, months, now);
    return { municipality, consumption, usage: consumption ? monthUsage(consumption, month, settings.prices) : null };
  }));
  const known = rows.flatMap(({ consumption, usage }) => (consumption && usage ? [{ consumption, usage }] : []));
  const sum = (value: (row: (typeof known)[number]) => number) => known.reduce((total, row) => total + value(row), 0);
  const unpriced = [...new Set(known.flatMap(({ usage }) => usage.unpriced))];
  const money = (usd: number) => moneyText(usd, settings.rate);
  const models = pricedModels(known.flatMap(({ consumption }) => consumption.usage.map((row) => row.model)));
  const name = monthLabel(month);

  return (
    <>
      <PageHeader
        title="Consumo"
        lede="Contas e uso da inteligência artificial em cada município. Aqui chegam só contagens: nomes e registros de estudantes ficam no ambiente do município."
        actions={
          <AutoFilterForm label="Mês do consumo">
            <label className="flex items-center gap-2 text-sm text-ink-soft">
              Mês
              <select name="mes" defaultValue={month} key={month} className={inputBoxCls}>
                {months.map((key) => <option key={key} value={key}>{monthLabel(key)}</option>)}
              </select>
            </label>
          </AutoFilterForm>
        }
      />
      {municipalities.length === 0 ? (
        <EmptyState title="Nenhum município ativo ainda" hint="Quando o primeiro ambiente estiver pronto, o consumo dele aparece aqui." action={<ButtonLink href="/plataforma/novo">Cadastrar um município</ButtonLink>} />
      ) : (
        <div className="grid gap-6">
          <DataBoard className="grid-cols-2 xl:grid-cols-4">
            <StatTile label="Contas ativas" value={whole(sum(({ consumption }) => consumption.accounts.total))} hint="Hoje, em todos os municípios" />
            <StatTile label="Entraram no mês" value={current ? whole(sum(({ consumption }) => consumption.entered)) : "—"} hint={current ? `Pessoas, em ${name}` : "Só no mês atual"} />
            <StatTile label="Pedidos à IA" value={whole(sum(({ usage }) => usage.calls))} hint={`Em ${name}`} />
            <StatTile label="Custo estimado da IA" value={<span className="text-2xl">{money(sum(({ usage }) => usage.usd))}</span>} hint={`Em ${name}`} />
          </DataBoard>

          <Card>
            <SectionTitle>Por município</SectionTitle>
            <NumbersTable
              caption={`Consumo por município em ${name}`}
              first="Município"
              columns={["Plano", "Contas ativas", "Entraram no mês", "Pedidos à IA", "Custo estimado"]}
              rows={rows.map(({ municipality, consumption, usage }) => ({
                key: municipality.slug,
                label: <Link href={`/plataforma/municipios/${municipality.slug}`} className="inline-flex min-h-11 items-center font-medium text-ink hover:text-action-ink hover:underline md:min-h-0">{municipality.name} ({municipality.uf})</Link>,
                detail: municipality.status === "suspenso" ? "Suspenso" : undefined,
                cells: [
                  municipality.aiEnabled ? "Com IA" : "Sem IA",
                  consumption ? whole(consumption.accounts.total) : <StatusBadge key="sem" kind="warn">Sem resposta</StatusBadge>,
                  consumption && current ? whole(consumption.entered) : "—",
                  usage ? whole(usage.calls) : "—",
                  usage ? money(usage.usd) : "—",
                ],
              }))}
            />
            {unpriced.length ? (
              <p className="mt-4 flex items-start gap-2 rounded-xl bg-amber-soft px-4 py-3 text-sm leading-relaxed text-amber">
                <Info size={16} aria-hidden className="mt-0.5 shrink-0" /> Sem preço cadastrado: {unpriced.join(", ")}. O custo desses pedidos ainda não entra na estimativa.
              </p>
            ) : null}
          </Card>

          <Card id="precos">
            <SectionTitle>Preços da estimativa</SectionTitle>
            <PricesForm
              rate={settings.rate}
              models={models.map((model) => ({ model, saved: settings.prices[model] ?? null, standard: defaultPrice(model) }))}
            />
          </Card>
        </div>
      )}
    </>
  );
}
