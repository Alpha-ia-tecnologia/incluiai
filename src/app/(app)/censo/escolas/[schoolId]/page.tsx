import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Check, CircleCheck, Eye, FileDown, Save, TriangleAlert, Upload } from "lucide-react";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { canOpenSchool, schoolImports, schoolReferences } from "@/lib/census";
import { schoolCoverage, schoolStudents } from "@/lib/census-monitor";
import { BLOCKING_ISSUES, COVERAGE_HINT, COVERAGE_LABEL, ISSUE_LABEL, MATCH_LABEL, brMoment, inepField, schoolFundebNote, type CoverageIssue, type CoverageRow, type CoverageStatus, type PlatformStudent } from "@/lib/census-core";
import { saveSchoolInep, saveStudentIneps, uploadCensusFile } from "@/actions/census";
import { Badge, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui";
import { CensusUploadForm, InepForm } from "@/components/census/census-forms";
import { HowToRead, StepLine } from "@/components/explain";
import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { BUTTON_CLS, inputCls, labelCls } from "@/components/form-styles";
import { isoToBr } from "@/lib/dates";
import { FederalGuidance } from "@/components/federal-guidance";
import { CENSUS_RULES } from "@/lib/federal-guidance";
import { plural } from "@/lib/format";
import { readCensusApplied, type SearchParams } from "@/lib/search-params";
import { BackLink } from "@/components/back-link";
import { redirectToLogin } from "@/lib/login-redirect";

const PENDING: Exclude<CoverageStatus, "dupla">[] = ["ausente", "sem_aee", "sem_comum", "sem_marcacao"];
const blocked = (row: CoverageRow) => row.issues.some((issue) => BLOCKING_ISSUES.has(issue));

function Issues({ issues }: { issues: readonly CoverageIssue[] }) {
  if (!issues.length) return null;
  return (
    <ul className="mt-1 grid gap-1 font-normal">
      {issues.map((issue) => <li key={issue} className="flex gap-1.5 text-sm leading-relaxed text-amber"><TriangleAlert size={14} aria-hidden className="mt-0.5 shrink-0" /> {ISSUE_LABEL[issue]}</li>)}
    </ul>
  );
}

type InepGroup = { key: string; title: string; hint: string; rows: { id: string; name: string; issues: readonly CoverageIssue[] }[] };

// No celular a linha vira cartão; os papéis de tabela ficam explícitos porque o `display` muda.
function InepTable({ schoolId, groups, students }: { schoolId: string; groups: InepGroup[]; students: PlatformStudent[] }) {
  const byId = new Map(students.map((student) => [student.id, student]));
  const fields = Object.fromEntries(students.map(({ id }) => [inepField(id), inepField(id)]));
  return (
    <ActionForm action={saveStudentIneps.bind(null, schoolId)} success="IDs INEP salvos." fields={fields} className="grid min-w-0 gap-3">
      <table role="table" aria-label="ID INEP dos estudantes" data-tabela-inep className="data-table max-sm:block max-sm:overflow-hidden">
        <colgroup><col /><col className="w-[120px]" /><col className="w-[190px]" /></colgroup>
        <thead role="rowgroup" className="max-sm:sr-only"><tr role="row"><th role="columnheader" scope="col">Estudante</th><th role="columnheader" scope="col">Nascimento</th><th role="columnheader" scope="col">ID INEP (12 números)</th></tr></thead>
        {groups.map((group) => (
          <tbody key={group.key} role="rowgroup" className="max-sm:block">
            <tr role="row" className="table-group max-sm:block">
              <th role="rowheader" scope="rowgroup" colSpan={3} className="max-sm:block">{group.title} ({group.rows.length})<span className="mt-1 block leading-relaxed font-normal text-ink-soft">{group.hint}</span></th>
            </tr>
            {group.rows.map((row) => {
              const student = byId.get(row.id);
              const field = inepField(row.id);
              return (
                <tr key={row.id} role="row" className="max-sm:block max-sm:border-b max-sm:border-line max-sm:p-3 max-sm:last:border-b-0 max-sm:*:block max-sm:*:border-0 max-sm:*:p-0">
                  <th role="rowheader" scope="row" className="min-w-0 break-words">
                    <Link href={`/estudantes/${row.id}`} className="-my-2 inline-flex min-h-11 w-fit items-center font-medium text-brand-strong underline underline-offset-4">{row.name}</Link>
                    <Issues issues={row.issues} />
                  </th>
                  <td role="cell" className="tabular-nums text-ink-soft"><span className="sm:sr-only">Nascimento </span>{student?.birthDate ? isoToBr(student.birthDate) : "sem data"}</td>
                  <td role="cell" className="max-sm:pt-2!">
                    <label htmlFor={field} className={`${labelCls} sm:sr-only`}>ID INEP<span className="sr-only"> de {row.name}</span></label>
                    <input id={field} name={field} inputMode="numeric" autoComplete="off" maxLength={20} defaultValue={student?.inepId ?? ""} className={`${inputCls} tabular-nums`} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        ))}
      </table>
      <div><PendingButton pendingText="Salvando…" className={BUTTON_CLS.primary}><Save size={16} aria-hidden /> Salvar tudo</PendingButton></div>
    </ActionForm>
  );
}

const LATEST = 3;
const IMPORT_STATUS: Record<string, string> = { previa: "Prévia aberta", aplicada: "Aplicada", descartada: "Descartada" };

function ImportList({ imports }: { imports: Awaited<ReturnType<typeof schoolImports>> }) {
  return (
    <ul className="grid gap-2 text-sm text-ink">
      {imports.map((item) => (
        <li key={item.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-surface-muted/60 px-4 py-2.5">
          <span className="font-medium">{brMoment(item.createdAt)}</span> · {item.createdByName}
          <Badge tone={item.status === "aplicada" ? "good" : item.status === "previa" ? "info" : "neutral"}>{IMPORT_STATUS[item.status] ?? item.status}</Badge>
          {item.summary ? <span className="text-ink-soft">{plural(item.summary.created, "cadastrado", "cadastrados")}, {plural(item.summary.updated, "atualizado", "atualizados")}{item.summary.classes ? `, ${plural(item.summary.classes, "turma nova", "turmas novas")}` : ""}</span> : null}
        </li>
      ))}
    </ul>
  );
}

export const metadata: Metadata = { title: "Censo da escola" };

export default async function CensusSchoolPage({ params, searchParams }: { params: Promise<{ schoolId: string }>; searchParams: Promise<SearchParams> }) {
  const prisma = await db();
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const { schoolId } = await params;
  if (!canOpenSchool(user, schoolId)) redirect("/censo");
  const school = await prisma.school.findUnique({ where: { id: schoolId }, select: { id: true, name: true, inepCode: true } });
  if (!school) notFound();
  const [students, result, imports, references] = await Promise.all([
    schoolStudents(schoolId),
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
  const groups: InepGroup[] = (result
    ? [
        ...PENDING.map((status) => ({ key: status, title: COVERAGE_LABEL[status], hint: COVERAGE_HINT[status], rows: rows.filter((row) => row.status === status) })),
        { key: "alerta", title: "Com dupla matrícula, mas com alerta no vínculo", hint: `${alerts.some(blocked) ? "Vínculo com impedimento não chega ao Fundeb. " : ""}Confira no Educacenso antes do fechamento.`, rows: alerts },
      ]
    : [{ key: "todos", title: "Estudantes com AEE", hint: "Com o ID INEP, a plataforma acha cada estudante no arquivo mesmo com outra grafia do nome.", rows: students.map(({ id, name }) => ({ id, name, issues: [] })) }]
  ).filter((group) => group.rows.length);

  return (
    <>
      <BackLink href="/censo">Censo Escolar</BackLink>
      <PageHeader title={`Censo: ${school.name}`} />
      <div className="grid min-w-0 max-w-4xl gap-6">
        {applied ? <p role="status" className="flex items-center gap-2 rounded-2xl bg-green-soft px-4 py-3 text-sm font-medium text-green"><Check size={18} aria-hidden /> Arquivo aplicado: {applied.created} {applied.created === 1 ? "estudante cadastrado" : "estudantes cadastrados"} e {applied.updated} {applied.updated === 1 ? "atualizado" : "atualizados"}. A referência da escola foi atualizada.</p> : null}

        <StepLine
          label="Como importar"
          items={[
            { icon: FileDown, label: "Exporte do Educacenso" },
            { icon: Upload, label: "Envie o arquivo" },
            { icon: Eye, label: "Confira a prévia" },
            { icon: CircleCheck, label: "Aplique" },
          ]}
        />

        <div className="grid min-w-0 gap-6 lg:grid-cols-2">
          <Card>
            <SectionTitle>Código INEP da escola</SectionTitle>
            <InepForm action={saveSchoolInep.bind(null, schoolId)} id="escola-inep" label="Código INEP (8 números)" name="inepCode" length={8} value={school.inepCode} />
            <p className="mt-2 text-sm text-ink-soft">Sem ele, vem do primeiro arquivo aplicado.</p>
          </Card>
          <Card>
            <SectionTitle>Importar o arquivo do Censo</SectionTitle>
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
              {groups.length ? <InepTable schoolId={schoolId} groups={groups} students={students} /> : null}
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
            <>
              <EmptyState title="Nenhum arquivo aplicado" hint="Importe o arquivo acima para conferir a dupla matrícula." />
              {groups.length ? <InepTable schoolId={schoolId} groups={groups} students={students} /> : null}
            </>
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
            <ImportList imports={imports.slice(0, LATEST)} />
            {imports.length > LATEST ? (
              <details>
                <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium text-brand-strong">Ver as anteriores ({imports.length - LATEST})</summary>
                <div className="mt-2"><ImportList imports={imports.slice(LATEST)} /></div>
              </details>
            ) : null}
          </section>
        ) : null}
      </div>
    </>
  );
}
