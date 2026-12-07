import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Save } from "lucide-react";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { redirectToLogin } from "@/lib/login-redirect";
import { incompleteStudents } from "@/lib/enrollments";
import { missingFields, missingText } from "@/lib/enrollment";
import { GRADE_YEAR_OPTIONS } from "@/lib/form-options";
import { SHIFTS } from "@/lib/scale";
import { ageFrom } from "@/lib/dates";
import { plural } from "@/lib/format";
import { completeRegistriesAction } from "@/actions/students";
import { ActionForm } from "@/components/action-form";
import { BackLink } from "@/components/back-link";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, inputCls } from "@/components/form-styles";
import { PendingButton } from "@/components/pending-button";
import { ButtonLink, EmptyState, PageHeader } from "@/components/ui";

export const metadata: Metadata = { title: "Cadastros a completar" };

export default async function IncompleteRegistriesPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "editRecord")) redirect("/");
  const prisma = await db();
  const students = await incompleteStudents(user);
  const schoolIds = [...new Set(students.map((student) => student.schoolId))];
  const classes = schoolIds.length ? await prisma.schoolClass.findMany({ where: { schoolId: { in: schoolIds } }, select: { name: true, schoolId: true }, orderBy: { name: "asc" } }) : [];

  return (
    <>
      <BackLink href="/estudantes">Estudantes</BackLink>
      <PageHeader
        title="Cadastros a completar"
        lede={students.length ? `${plural(students.length, "estudante", "estudantes")} com dados que o Censo não informa. Preencha o que souber e salve tudo de uma vez.` : undefined}
      />
      {students.length ? (
        <ActionForm action={completeRegistriesAction} className="grid gap-4">
          {schoolIds.map((schoolId) => (
            <datalist key={schoolId} id={`turmas-${schoolId}`}>
              {classes.filter((item) => item.schoolId === schoolId).map((item) => <option key={item.name} value={item.name} />)}
            </datalist>
          ))}
          <ul className="divide-y divide-line rounded-2xl border border-line bg-paper-raised">
            {students.map((student) => {
              const missing = missingFields(student);
              const field = (name: string) => `${name}-${student.id}`;
              return (
                <li key={student.id} data-a-completar={student.id} className="grid gap-3 px-4 py-4 sm:px-5 lg:grid-cols-[16rem_1fr] lg:gap-6">
                  <div className="min-w-0">
                    <Link href={`/estudantes/${student.id}/cadastro`} className="text-sm font-medium text-ink underline-offset-4 hover:underline">{student.name}</Link>
                    <p className="text-sm text-ink-soft">{[`${ageFrom(student.birthDate)} anos`, schoolIds.length > 1 ? student.school.name : ""].filter(Boolean).join(" · ")}</p>
                    <p className="mt-1 text-sm text-amber">{missingText(student)}</p>
                  </div>
                  <div className="flex flex-wrap items-end gap-3 [&>div]:grow [&>div]:basis-40 [&>div:has([name^=guardianName])]:basis-60">
                    {missing.includes("gradeYear") ? (
                      <Field id={field("gradeYear")} label="Ano / série">
                        {(control) => (
                          <select {...control} name={field("gradeYear")} defaultValue="" className={inputCls}>
                            <option value="">Escolha</option>
                            {GRADE_YEAR_OPTIONS.map((grade) => <option key={grade}>{grade}</option>)}
                          </select>
                        )}
                      </Field>
                    ) : null}
                    {missing.includes("className") ? <Field id={field("className")} label="Turma">{(control) => <input {...control} name={field("className")} list={`turmas-${student.schoolId}`} maxLength={40} className={inputCls} />}</Field> : null}
                    {missing.includes("shift") ? (
                      <Field id={field("shift")} label="Turno">
                        {(control) => (
                          <select {...control} name={field("shift")} defaultValue="" className={inputCls}>
                            <option value="">Escolha</option>
                            {Object.entries(SHIFTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                          </select>
                        )}
                      </Field>
                    ) : null}
                    {missing.includes("guardianName") ? <Field id={field("guardianName")} label="Responsável">{(control) => <input {...control} name={field("guardianName")} maxLength={120} className={inputCls} />}</Field> : null}
                    {missing.includes("guardianName") && !student.guardianPhone ? <Field id={field("guardianPhone")} label="Telefone" note="opcional">{(control) => <input {...control} name={field("guardianPhone")} type="tel" maxLength={40} className={inputCls} />}</Field> : null}
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="save-bar flex flex-wrap items-center gap-3">
            <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando…"><Save size={16} aria-hidden /> Salvar tudo</PendingButton>
          </div>
        </ActionForm>
      ) : (
        <EmptyState title="Nenhum cadastro a completar" hint="Todos os estudantes têm ano, turma, turno e responsável." action={<ButtonLink href="/estudantes" variant="quiet">Ver estudantes</ButtonLink>} />
      )}
    </>
  );
}
