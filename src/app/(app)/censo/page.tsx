import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarClock, EyeOff, FileDown, GitCompareArrows, ShieldCheck, Upload, UserLock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { censusOverview } from "@/lib/census";
import { getMonitor, recentChecks } from "@/lib/census-monitor";
import { brMoment, fundebComparison, monitorState } from "@/lib/census-core";
import { STAGE_GROUPS } from "@/lib/educacenso";
import { smallNumber } from "@/lib/assessment";
import { saveCensusWindow, saveFndeCount, verifyCensusNow } from "@/actions/census";
import { Badge, ButtonLink, Card, EmptyState, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";
import { AREA_ICONS } from "@/components/icons";
import { DataBoard, StatTile } from "@/components/viz/cards";
import { BarList } from "@/components/viz/charts";
import { CensusVerifyForm, CensusWindowForm, FndeForm } from "@/components/census/census-forms";
import { Assurances, HowToRead, StepLine } from "@/components/explain";
import { FederalGuidance } from "@/components/federal-guidance";
import { CENSUS_RULES } from "@/lib/federal-guidance";
import { redirectToLogin } from "@/lib/login-redirect";

const STATUS_TONE = { ativo: "good", aguardando: "info", fora: "mid", desligado: "neutral" } as const;

type CensusSchool = NonNullable<Awaited<ReturnType<typeof censusOverview>>>["schools"][number];

function SchoolStatus({ school, count }: { school: CensusSchool; count: (value: number) => string }) {
  if (!school.coverage) return <StatusBadge kind="off" wrap>Sem arquivo aplicado</StatusBadge>;
  return school.coverage.pending ? <StatusBadge kind="warn" wrap>{count(school.coverage.pending)} com pendência</StatusBadge> : <StatusBadge kind="done">Sem pendências</StatusBadge>;
}

function SchoolNumbers({ school, count }: { school: CensusSchool; count: (value: number) => string }) {
  return (
    <span className="block text-sm text-ink">
      {school.platformAee} {school.platformAee === 1 ? "estudante" : "estudantes"} com AEE
      <span className="block text-xs text-ink-soft">
        {[school.coverage ? `dupla matrícula confirmada: ${count(school.coverage.confirmed)}${school.coverage.percent !== null ? ` (${school.coverage.percent}%)` : ""}` : "", school.platformAee ? `registro de referência: ${count(school.referenced)}` : ""].filter(Boolean).join(" · ")}
      </span>
    </span>
  );
}

const LATEST = 3;

function ChecksTable({ checks, count }: { checks: Awaited<ReturnType<typeof recentChecks>>; count: (value: number) => string }) {
  return (
    <table className="data-table">
      <colgroup><col className="w-[22%]" /><col className="w-[30%]" /><col /></colgroup>
      <thead><tr><th scope="col">Quando</th><th scope="col">Como</th><th scope="col">Resultado</th></tr></thead>
      <tbody>
        {checks.map((check) => (
          <tr key={check.id}>
            <td className="font-medium text-ink tabular-nums">{brMoment(check.at)}</td>
            <td className="text-ink-soft">{check.trigger === "agendada" ? "agendada" : `manual, por ${check.actorName}`}</td>
            <td className="text-ink">{check.ok ? `${check.confirmed} confirmados e ${count(check.pending)} com pendência em ${check.schools === 1 ? "1 escola" : `${check.schools} escolas`}` : "nenhuma escola com arquivo aplicado"}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const metadata: Metadata = { title: "Censo Escolar" };

// Censo Escolar (Educacenso): o INEP não tem API. A escola exporta o arquivo de migração.
export default async function CensusPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const overview = await censusOverview(user);
  if (!overview) redirect("/");
  const now = new Date();
  const [{ row: monitor, config }, checks] = await Promise.all([getMonitor(now), recentChecks()]);
  const state = monitorState(config, now, checks[0]?.at ?? null);
  const { access, totals } = overview;
  const count = (value: number) => (access.network ? smallNumber(value) : String(value));
  const { estimate } = overview;
  const opens = overview.schools.some((school) => school.canOpen);
  const fnde = fundebComparison(estimate.considered, monitor.fndeAee);
  const stages = Object.entries(estimate.byStage).sort(([a], [b]) => a.localeCompare(b));
  const outside = [
    estimate.notVerifiable && `${count(estimate.notVerifiable)} sem classe comum presencial pública nos arquivos da rede (pode estar no estado ou em outro município)`,
    estimate.blocked && `${count(estimate.blocked)} com vínculo que o Educacenso recusa ou não importa`,
    estimate.repeated && `${count(estimate.repeated)} com AEE em mais de uma escola (contam uma vez)`,
    estimate.otherNetwork && `${count(estimate.otherNetwork)} com AEE em escola estadual (contam para o estado)`,
    estimate.partner && `${count(estimate.partner)} com AEE em instituição conveniada (contam se ela atuar só em educação especial)`,
  ].filter(Boolean);

  return (
    <>
      <PageHeader title="Censo Escolar" />
      <div className="grid min-w-0 max-w-4xl gap-6">
        <StepLine
          label="Como o Censo chega à plataforma"
          items={[
            { icon: FileDown, label: "A escola exporta do Educacenso" },
            { icon: Upload, label: "Envia o arquivo" },
            { icon: GitCompareArrows, label: "Confere o cadastro" },
            { icon: ShieldCheck, label: "Vê a dupla matrícula" },
          ]}
        />
        <Card>
          <SectionTitle>Registro de referência para declarar no Censo</SectionTitle>
          {overview.platformAee ? (
            <>
              <p className="font-display text-3xl font-bold leading-none tracking-tight text-ink tabular-nums">
                {count(overview.referenced)}<span className="ml-1.5 text-xl font-normal text-ink-soft">de {overview.platformAee}</span>
              </p>
              <p className="mt-2 mb-4 text-sm text-ink-soft">estudantes com AEE têm estudo de caso concluído ou PAEE</p>
            </>
          ) : null}
          <FederalGuidance rules={CENSUS_RULES} summary="O que basta para declarar" />
        </Card>
        <Card>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <SectionTitle>Verificação na janela do Censo</SectionTitle>
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink"><CalendarClock size={16} aria-hidden className="text-brand-strong" /> {state.title} <Badge tone={STATUS_TONE[state.status]}>{config.times.join(" e ")}</Badge></p>
              <p className="mt-1 text-sm leading-relaxed text-ink-soft">{state.text}</p>
              <p className="mt-1 text-sm text-ink-soft">Compara o AEE com o último arquivo de cada escola. Mudou a pendência, a coordenação é avisada.</p>
            </div>
            <CensusVerifyForm action={verifyCensusNow} />
          </div>
          {access.canConfigure ? (
            <details className="mt-4 border-t border-line pt-4">
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-brand-strong">Configurar a janela do Censo</summary>
              <div className="mt-3"><CensusWindowForm action={saveCensusWindow} config={config} /></div>
            </details>
          ) : null}
        </Card>

        <section aria-labelledby="censo-contagens" className="grid min-w-0 gap-3">
          <h2 id="censo-contagens" className="text-base font-medium text-ink">Contagens {access.network ? "da rede" : "da escola"}</h2>
          <p className="text-sm text-ink-soft">
            {overview.withFile ? `Último arquivo aplicado de ${overview.withFile === 1 ? "1 escola" : `${overview.withFile} escolas`}` : "Nenhuma escola aplicou o arquivo ainda"}
            {overview.schools.length > overview.withFile ? ` · ${overview.schools.length - overview.withFile} sem arquivo` : ""}
          </p>
          <DataBoard className="sm:grid-cols-3">
            <StatTile label="Educação especial no Censo" value={totals.especial} hint="Deficiência, TEA ou altas habilidades" />
            <StatTile label="Matrículas no AEE" value={totals.aee} />
            <StatTile label="Dupla matrícula no arquivo" value={totals.dupla} hint="AEE e classe comum presencial" />
            <StatTile label="AEE sem classe comum" value={count(totals.aeeSemComum)} hint="Dupla matrícula não confirmada" />
            <StatTile label="Educação especial sem AEE" value={count(totals.especialSemAee)} hint="Confira se precisa do AEE" />
            <StatTile label="Com AEE na plataforma" value={overview.platformAee} hint={`${overview.attended} com atendimento nos últimos 60 dias`} />
          </DataBoard>
          <HowToRead summary="Educação especial não é o mesmo que AEE">
            Só o AEE com classe comum conta como dupla matrícula no Fundeb.
          </HowToRead>
          <Card>
            <SectionTitle>AEE que o FNDE deve considerar (estimativa)</SectionTitle>
            <p className="font-display text-3xl font-bold leading-none tracking-tight text-ink tabular-nums">{estimate.considered}</p>
            {stages.length ? <p className="mt-2 text-sm text-ink"><span className="font-medium">Por etapa:</span> {stages.map(([stage, value]) => `${STAGE_GROUPS[stage] ?? "Etapa não informada"} ${count(value)}`).join(" · ")}.</p> : null}
            {outside.length ? (
              <div className="mt-3 text-sm text-ink">
                <p className="font-medium">Fora da estimativa:</p>
                <ul className="mt-1 grid list-disc gap-1 pl-5">{outside.map((item) => <li key={String(item)}>{item}</li>)}</ul>
              </div>
            ) : null}
            <HowToRead summary="Quem conta (Nota Técnica Conjunta nº 12/2025)" className="mt-2">
              <ul className="grid list-disc gap-1 pl-5">
                <li>Aluno com deficiência, TEA ou altas habilidades.</li>
                <li>Vínculo de AEE aceito pelo Educacenso, em escola municipal.</li>
                <li>Classe comum presencial em escola pública, no mesmo arquivo ou no de outra escola da rede.</li>
                <li>Cada aluno conta uma vez.</li>
              </ul>
            </HowToRead>
          </Card>
          <Card>
            <SectionTitle>Comparação com o FNDE</SectionTitle>
            {monitor.fndeAee !== null ? (
              <div data-fnde-barras className="mb-4">
                <BarList
                  empty="Nenhuma matrícula de AEE no FNDE nem nos arquivos."
                  rows={[
                    { key: "fnde", label: `Consideradas pelo FNDE${monitor.fndeYear ? ` · Fundeb ${monitor.fndeYear}` : ""}`, value: monitor.fndeAee },
                    { key: "arquivos", label: "Estimativa dos arquivos", value: estimate.considered },
                  ]}
                />
              </div>
            ) : null}
            <p className="text-sm leading-relaxed text-ink">{access.network || monitor.fndeAee !== null ? fnde.text : "A Secretaria informa o número do FNDE para comparar."}</p>
            {access.network ? <div className="mt-4"><FndeForm action={saveFndeCount} value={monitor.fndeAee} year={monitor.fndeYear ?? now.getFullYear()} /></div> : null}
          </Card>
        </section>

        <section aria-labelledby="censo-escolas" className="grid min-w-0 gap-3">
          <h2 id="censo-escolas" className="text-base font-medium text-ink">{access.network ? "Escolas" : "Sua escola"}</h2>
          {access.network ? (
            <Assurances
              label="O que a rede vê"
              items={[
                { icon: EyeOff, text: "A rede vê só os números" },
                { icon: UserLock, text: "Nomes ficam com a coordenação" },
              ]}
            />
          ) : null}
          <table className="data-table max-lg:hidden">
            <colgroup><col className="w-[28%]" /><col className="w-[19%]" /><col className="w-[19%]" /><col />{opens ? <col className="w-[160px]" /> : null}</colgroup>
            <thead><tr><th scope="col">Escola</th><th scope="col">Arquivo do Censo</th><th scope="col">Situação</th><th scope="col">Na plataforma</th>{opens ? <th scope="col"><span className="sr-only">Ações</span></th> : null}</tr></thead>
            <tbody>
              {overview.schools.map((school) => (
                <tr key={school.id}>
                  <th scope="row">
                    <span className="block">{school.name}</span>
                    <span className="block text-xs font-normal text-ink-soft">{school.inepCode ? `INEP ${school.inepCode}` : "Sem código INEP"}</span>
                    {school.note && school.note.tone !== "ok" ? <span className="mt-1 block text-xs font-normal leading-relaxed text-amber">{school.note.text}</span> : null}
                  </th>
                  <td className="text-ink-soft">{school.importedAt ? <>Aplicado em {brMoment(school.importedAt)}{school.importedByName ? <span className="block text-xs">por {school.importedByName}</span> : null}</> : "—"}</td>
                  <td><SchoolStatus school={school} count={count} /></td>
                  <td><SchoolNumbers school={school} count={count} /></td>
                  {opens ? <td>{school.canOpen ? <span className="flex justify-end"><ButtonLink href={`/censo/escolas/${school.id}`} variant="quiet" size="sm" icon={AREA_ICONS.escolas} className="whitespace-nowrap">Abrir a escola</ButtonLink></span> : null}</td> : null}
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="grid min-w-0 gap-3 lg:hidden">
            {overview.schools.map((school) => (
              <li key={school.id} className="min-w-0 rounded-2xl border border-line bg-paper-raised p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="min-w-0 break-words text-sm font-medium text-ink">{school.name}</h3>
                  <SchoolStatus school={school} count={count} />
                </div>
                <p className="mt-1 text-sm text-ink-soft">{school.inepCode ? `INEP ${school.inepCode}` : "Sem código INEP"}{school.importedAt ? ` · arquivo aplicado em ${brMoment(school.importedAt)}${school.importedByName ? ` por ${school.importedByName}` : ""}` : ""}</p>
                {school.note && school.note.tone !== "ok" ? <p className="mt-2 text-sm leading-relaxed text-amber">{school.note.text}</p> : null}
                <div className="mt-2"><SchoolNumbers school={school} count={count} /></div>
                {school.canOpen ? <ButtonLink href={`/censo/escolas/${school.id}`} variant="secondary" size="sm" icon={AREA_ICONS.escolas} className="mt-3">Abrir a escola</ButtonLink> : null}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="censo-historico" className="grid min-w-0 gap-3">
          <h2 id="censo-historico" className="text-base font-medium text-ink">Histórico das verificações</h2>
          {checks.length ? (
            <>
              <ChecksTable checks={checks.slice(0, LATEST)} count={count} />
              {checks.length > LATEST ? (
                <details>
                  <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-brand-strong">Ver as anteriores ({checks.length - LATEST})</summary>
                  <div className="mt-2"><ChecksTable checks={checks.slice(LATEST)} count={count} /></div>
                </details>
              ) : null}
            </>
          ) : (
            <EmptyState title="Nenhuma verificação ainda" hint="Aparecem nos horários da janela ou em Verificar agora." />
          )}
        </section>
      </div>
    </>
  );
}
