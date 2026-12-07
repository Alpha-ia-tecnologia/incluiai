import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, CircleCheck, Eye, FileDown, TriangleAlert, Upload } from "lucide-react";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { canOpenSchool, schoolImports, schoolReferences } from "@/lib/census";
import { schoolCoverage } from "@/lib/census-monitor";
import { BLOCKING_ISSUES, COVERAGE_HINT, COVERAGE_LABEL, ISSUE_LABEL, MATCH_LABEL, brMoment, schoolFundebNote, type CoverageRow, type CoverageStatus } from "@/lib/census-core";
import { saveSchoolInep, saveStudentInep, uploadCensusFile } from "@/actions/census";
import { Badge, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui";
import { CensusUploadForm, InepForm } from "@/components/census/census-forms";
import { HowToRead, Steps } from "@/components/explain";
import { FederalGuidance } from "@/components/federal-guidance";
import { CENSUS_RULES } from "@/lib/federal-guidance";
import { plural } from "@/lib/format";
import { readCensusApplied, type SearchParams } from "@/lib/search-params";
import { BackLink } from "@/components/back-link";
import { redirectToLogin } from "@/lib/login-redirect";

const PENDING: Exclude<CoverageStatus, "dupla">[] = ["ausente", "sem_aee", "sem_comum", "sem_marcacao"];
const blocked = (row: CoverageRow) => row.issues.some((issue) => BLOCKING_ISSUES.has(issue));

function Issues({ row }: { row: CoverageRow }) {
  if (!row.issues.length) return null;
  return (
    <ul className="grid gap-1">
      {row.issues.map((issue) => <li key={issue} className="flex gap-1.5 text-sm leading-relaxed text-amber"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /> {ISSUE_LABEL[issue]}</li>)}
    </ul>
  );
}
const IMPORT_STATUS: Record<string, string> = { previa: "Prévia aberta", aplicada: "Aplicada", descartada: "Descartada" };

export const metadata: Metadata = { title: "Censo da escola" };

export default async function CensusSchoolPage({ params, searchParams }: { params: Promise<{ schoolId: string }>; searchParams: Promise<SearchParams> }) {
  const prisma = await db();
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const { schoolId } = await params;
  if (!canOpenSchool(user, schoolId)) redirect("/censo");
  const school = await prisma.school.findUnique({ where: { id: schoolId }, select: { id: true, name: true, inepCode: true } });
  if (!school) notFound();
  const [result, imports, references] = await Promise.all([
    schoolCoverage(schoolId),
    schoolImports(schoolId),
    schoolReferences(schoolId),
  ]);
  // Orientação do INEP: estudo de caso concluído ou PAEE respaldam a declaração no Censo.
  const unreferenced = references.filter((row) => !row.backed);
  const referenced = references.filter((row) => row.backed);
  const applied = readCensusApplied(await searchParams);
  const open = imports.find((item) => item.status === "previa");
  const rows = result?.coverage.rows ?? [];
  const note = result ? schoolFundebNote(result.info) : null;
  const alerts = rows.filter((row) => row.status === "dupla" && row.issues.length);

  return (
    <>
      <BackLink href="/censo">Censo Escolar</BackLink>
      <PageHeader title={`Censo: ${school.name}`} />
      <div className="grid min-w-0 max-w-4xl gap-6">
        {applied ? <p role="status" className="flex items-center gap-2 rounded-2xl bg-green-soft px-4 py-3 text-sm font-medium text-green"><Check size={18} aria-hidden /> Arquivo aplicado: {applied.created} {applied.created === 1 ? "estudante cadastrado" : "estudantes cadastrados"} e {applied.updated} {applied.updated === 1 ? "atualizado" : "atualizados"}. A referência da escola foi atualizada.</p> : null}

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <Card>
            <SectionTitle>Código INEP da escola</SectionTitle>
            <InepForm action={saveSchoolInep.bind(null, schoolId)} id="escola-inep" label="Código INEP (8 números)" name="inepCode" length={8} value={school.inepCode} />
            <p className="mt-2 text-sm text-ink-soft">Sem ele, vem do primeiro arquivo aplicado.</p>
          </Card>
          <Card>
            <SectionTitle>Importar o arquivo do Censo</SectionTitle>
            <Steps
              label="Como importar"
              className="mb-4"
              items={[
                { icon: FileDown, label: "Exporte do Educacenso" },
                { icon: Upload, label: "Envie o arquivo" },
                { icon: Eye, label: "Confira a prévia" },
                { icon: CircleCheck, label: "Aplique" },
              ]}
            />
            {open ? <p className="mb-3 text-sm"><Link href={`/censo/importacoes/${open.id}`} className="font-medium text-brand-strong underline underline-offset-4">Continuar a prévia de {brMoment(open.createdAt)}</Link></p> : null}
            <CensusUploadForm action={uploadCensusFile.bind(null, schoolId)} />
          </Card>
        </div>

        <section aria-labelledby="censo-dupla" className="grid min-w-0 gap-3">
          <h2 id="censo-dupla" className="text-base font-medium text-ink">Dupla matrícula dos estudantes do AEE</h2>
          {result ? (
            <>
              <p className="text-sm text-ink-soft">Conferido com o arquivo aplicado em {brMoment(result.importedAt)}: <strong className="font-medium text-ink tabular-nums">{result.coverage.confirmed} de {rows.length}</strong> {rows.length === 1 ? "confirmado" : "confirmados"}.</p>
              <HowToRead summary="O que é confirmado">Matrícula no Censo com classe comum presencial e AEE, sem impedimento no vínculo.</HowToRead>
              {note ? <p className={`rounded-2xl px-4 py-3 text-sm leading-relaxed ${note.tone === "ok" ? "bg-green-soft text-green" : "bg-amber-soft text-amber"}`}>{note.text}</p> : null}
              {PENDING.map((status) => {
                const list = rows.filter((row) => row.status === status);
                if (!list.length) return null;
                return (
                  <Card key={status}>
                    <SectionTitle>{COVERAGE_LABEL[status]} ({list.length})</SectionTitle>
                    <p className="mb-3 text-sm text-ink-soft">{COVERAGE_HINT[status]}</p>
                    <ul className="grid gap-3">
                      {list.map((row) => (
                        <li key={row.id} className="grid min-w-0 gap-2 rounded-xl bg-surface-muted/60 p-3">
                          <Link href={`/estudantes/${row.id}`} className="-my-2 inline-flex min-h-11 w-fit items-center text-sm font-medium text-brand-strong underline underline-offset-4">{row.name}</Link>
                          <Issues row={row} />
                          {status === "ausente" ? <InepForm action={saveStudentInep.bind(null, row.id, schoolId)} id={`inep-${row.id}`} label="ID INEP do estudante (12 números)" name="inepId" length={12} /> : null}
                        </li>
                      ))}
                    </ul>
                  </Card>
                );
              })}
              {alerts.length ? (
                <Card>
                  <SectionTitle>Com dupla matrícula, mas com alerta no vínculo ({alerts.length})</SectionTitle>
                  <p className="mb-3 text-sm text-ink-soft">{alerts.some(blocked) ? "Vínculo com impedimento não chega ao Fundeb. " : ""}Confira no Educacenso antes do fechamento.</p>
                  <ul className="grid gap-3">
                    {alerts.map((row) => (
                      <li key={row.id} className="grid min-w-0 gap-2 rounded-xl bg-surface-muted/60 p-3">
                        <Link href={`/estudantes/${row.id}`} className="-my-2 inline-flex min-h-11 w-fit items-center text-sm font-medium text-brand-strong underline underline-offset-4">{row.name}</Link>
                        <Issues row={row} />
                      </li>
                    ))}
                  </ul>
                </Card>
              ) : null}
              {result.coverage.confirmed ? (
                <details className="rounded-2xl border border-line bg-paper-raised p-4">
                  <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-ink">Confirmados ({result.coverage.confirmed})</summary>
                  <ul className="mt-2 grid gap-1 text-sm text-ink">
                    {rows.filter((row) => row.status === "dupla" && !blocked(row)).map((row) => <li key={row.id}>{row.name} <span className="text-ink-soft">(pelo {row.matchedBy ? MATCH_LABEL[row.matchedBy] : "cadastro"}{row.regularAt ? `; classe comum em ${row.regularAt}` : ""})</span></li>)}
                  </ul>
                </details>
              ) : null}
            </>
          ) : (
            <EmptyState title="Nenhum arquivo aplicado" hint="Importe o arquivo acima para conferir a dupla matrícula." />
          )}
        </section>

        {references.length ? (
          <section aria-labelledby="censo-referencia" className="grid min-w-0 gap-3">
            <h2 id="censo-referencia" className="text-base font-medium text-ink">Registro de referência para declarar no Censo</h2>
            <p className="text-sm text-ink-soft"><strong className="font-medium text-ink tabular-nums">{referenced.length} de {references.length}</strong> com estudo de caso concluído ou PAEE.</p>
            <FederalGuidance rules={CENSUS_RULES} summary="O que basta para declarar" />
            {unreferenced.length ? (
              <Card>
                <SectionTitle>Sem registro de referência ({unreferenced.length})</SectionTitle>
                <ul className="grid gap-2">
                  {unreferenced.map((row) => (
                    <li key={row.id} className="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl bg-surface-muted/60 px-3 py-2">
                      <Link href={`/estudantes/${row.id}`} className="inline-flex min-h-11 min-w-0 items-center break-words text-sm font-medium text-brand-strong underline underline-offset-4">{row.name}</Link>
                      <Link href={`/estudantes/${row.id}/estudo-de-caso`} className="inline-flex min-h-11 items-center text-sm text-ink-soft underline underline-offset-4">Concluir o estudo de caso</Link>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
            {referenced.length ? (
              <details className="rounded-2xl border border-line bg-paper-raised p-4">
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-ink">Com registro de referência ({referenced.length})</summary>
                <ul className="mt-2 grid gap-1 text-sm text-ink">
                  {referenced.map((row) => <li key={row.id}>{row.name} <span className="text-ink-soft">({row.records.join(", ")})</span></li>)}
                </ul>
              </details>
            ) : null}
          </section>
        ) : null}

        {imports.length ? (
          <section aria-labelledby="censo-importacoes" className="grid min-w-0 gap-2">
            <h2 id="censo-importacoes" className="text-base font-medium text-ink">Importações</h2>
            <ul className="grid gap-2 text-sm text-ink">
              {imports.map((item) => (
                <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-muted/60 px-4 py-2.5">
                  <span className="font-medium">{brMoment(item.createdAt)}</span> · {item.createdByName}
                  <Badge tone={item.status === "aplicada" ? "good" : item.status === "previa" ? "info" : "neutral"}>{IMPORT_STATUS[item.status] ?? item.status}</Badge>
                  {item.summary ? <span className="text-ink-soft">{item.summary.created} cadastrados, {item.summary.updated} atualizados{item.summary.classes ? `, ${plural(item.summary.classes, "turma nova", "turmas novas")}` : ""}</span> : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </>
  );
}
