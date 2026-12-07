import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CalendarCheck } from "lucide-react";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { studentScopeWhere } from "@/lib/policy";
import { redirectToLogin } from "@/lib/login-redirect";
import { param, type SearchParams } from "@/lib/search-params";
import { classKeyOf, parseClassKey } from "@/lib/class-lessons";
import { classForYearTurn } from "@/lib/enrollments";
import { CreatedNotice } from "@/components/created-notice";
import { nextGrade, readYearTurn, yearTurnChoice } from "@/lib/enrollment";
import { SHIFTS } from "@/lib/scale";
import { plural } from "@/lib/format";
import { turnYearAction } from "@/actions/students";
import { ActionForm } from "@/components/action-form";
import { AutoFilterForm } from "@/components/auto-filter-form";
import { BackLink } from "@/components/back-link";
import { ChoiceField } from "@/components/choice-field";
import { BUTTON_CLS, choiceCls, inputCls, labelCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { Card, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Virada do ano" };

export default async function YearTurnPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "management")) redirect("/");
  if (!can(user.role, "editRecord")) redirect("/cadastros");
  const prisma = await db();
  const query = await searchParams;
  const key = parseClassKey(param(query.turma));
  const done = readYearTurn(query);
  const inScope = await prisma.student.findMany({ where: { status: "ativo", ...studentScopeWhere(user) }, select: { schoolId: true, className: true, school: { select: { name: true } } } });
  const groups = new Map<string, { schoolId: string; className: string; school: string; count: number }>();
  for (const student of inScope) {
    const group = groups.get(classKeyOf(student)) ?? { schoolId: student.schoolId, className: student.className, school: student.school.name, count: 0 };
    groups.set(classKeyOf(student), { ...group, count: group.count + 1 });
  }
  const classes = [...groups].sort(([, a], [, b]) => a.school.localeCompare(b.school, "pt-BR") || a.className.localeCompare(b.className, "pt-BR"));
  const severalSchools = new Set(classes.map(([, group]) => group.schoolId)).size > 1;
  const selected = key && groups.has(classKeyOf(key)) ? classKeyOf(key) : "";
  const students = selected && key ? await classForYearTurn(user, key) : [];
  const schoolClasses = students.length ? await prisma.schoolClass.findMany({ where: { schoolId: students[0].schoolId }, select: { name: true }, orderBy: { name: "asc" } }) : [];

  return (
    <>
      <BackLink href="/cadastros">Escolas e turmas</BackLink>
      <PageHeader title="Virada do ano" lede="Uma turma por vez: diga quem avança, quem continua no mesmo ano e quem concluiu. O histórico de cada estudante não muda." />
      {done ? <CreatedNotice key={done} className="mb-5">{done}</CreatedNotice> : null}
      {classes.length ? (
        <AutoFilterForm label="Escolher a turma" className="mb-5">
          <label htmlFor="virada-turma" className={labelCls}>Turma</label>
          <select id="virada-turma" name="turma" defaultValue={selected} className={`${inputCls} max-w-md`}>
            <option value="">Escolha a turma</option>
            {classes.map(([value, group]) => <option key={value} value={value}>{group.className}{severalSchools ? ` — ${group.school}` : ""} ({plural(group.count, "estudante", "estudantes")})</option>)}
          </select>
          <button type="submit" className="sr-only">Abrir a turma</button>
        </AutoFilterForm>
      ) : <EmptyState title="Nenhum estudante em acompanhamento" hint="Cadastre os estudantes antes de virar o ano." />}

      {students.length ? (
        <ActionForm key={selected} action={turnYearAction.bind(null, selected)} className="grid gap-5">
          <Card className="@container">
            <h2 className="mb-1 text-base font-medium text-ink">Para onde vai quem avança</h2>
            <p className="mb-4 text-sm text-ink-soft">O ano sobe sozinho; escolha a turma e o turno.</p>
            <div className="grid items-start gap-4 @md:grid-cols-2">
              <ChoiceField name="className" label="Turma no ano novo *" options={[...new Set([...schoolClasses.map((item) => item.name), students[0].className])]} defaultValue={students[0].className} required otherPlaceholder="Ex.: Turma C" />
              <ChoiceField name="shift" label="Turno *" options={Object.entries(SHIFTS).map(([value, label]) => ({ value, label }))} defaultValue={students[0].shift} required otherPlaceholder="Ex.: Noite" />
            </div>
          </Card>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-paper-raised">
            {students.map((student) => {
              const next = nextGrade(student.gradeYear);
              const initial = yearTurnChoice(student.gradeYear);
              const options = [
                next ? { value: "avanca", label: `Avança para ${next.gradeYear}` } : null,
                { value: "continua", label: `Continua em ${student.gradeYear}` },
                { value: "concluiu", label: "Concluiu: encerrar" },
                { value: "depois", label: "Decidir depois" },
              ].filter((option) => option !== null);
              return (
                <li key={`${student.id}-${student.gradeYear}`} data-virada={student.id} className="px-4 py-4 sm:px-5">
                  <fieldset>
                    <legend className="mb-2 text-sm font-medium text-ink">{student.name} <span className="font-normal text-ink-soft">· {student.gradeYear}</span></legend>
                    <input type="hidden" name={`de-${student.id}`} value={student.gradeYear} />
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                      {options.map((option) => (
                        <label key={option.value} className={choiceCls}>
                          <input type="radio" name={`escolha-${student.id}`} value={option.value} defaultChecked={option.value === initial} className="size-5 accent-brand" /> {option.label}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </li>
              );
            })}
          </ul>
          <div className="save-bar flex flex-wrap items-center gap-3">
            <PendingButton className={BUTTON_CLS.primary} pendingText="Virando o ano…"><CalendarCheck size={16} aria-hidden /> Virar o ano da turma</PendingButton>
          </div>
        </ActionForm>
      ) : selected ? <EmptyState title="Nenhum estudante nesta turma" hint="Escolha outra turma." /> : null}
    </>
  );
}
