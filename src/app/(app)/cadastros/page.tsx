import type { Metadata } from "next";
import { recordJourneyMark } from "@/lib/user-journey";
import Link from "next/link";
import { redirect } from "next/navigation";
import { db } from "@/lib/prisma";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { fixedSchoolId, schoolScopeWhere } from "@/lib/policy";
import { createSchool, createClass, deleteClass } from "@/actions/admin";
import { ActionForm } from "@/components/action-form";
import { PendingButton } from "@/components/pending-button";
import { SHIFTS } from "@/lib/scale";
import { ButtonLink, PageHeader, Card, SectionTitle, EmptyState, IconButton } from "@/components/ui";
import { ACTION_ICONS, AREA_ICONS } from "@/components/icons";
import { plural } from "@/lib/format";
import { ChoiceField } from "@/components/choice-field";
import { CLASS_NAME_OPTIONS, GRADE_YEAR_OPTIONS, REGION_OPTIONS } from "@/lib/form-options";
import { CalendarCheck, ListChecks, MapPin, Save, School as SchoolIcon, Users } from "lucide-react";
import { buttonCls, inputCls, labelCls, linkCls, BUTTON_CLS } from "@/components/form-styles";
import { redirectToLogin } from "@/lib/login-redirect";

const shiftOptions = Object.entries(SHIFTS).map(([value, label]) => ({ value, label }));
const formCls = "@container flex flex-1 flex-col gap-5";
const fieldsCls = "grid items-start gap-4 @md:grid-cols-2";
const footerCls = "mt-auto flex flex-wrap items-center justify-end gap-x-3 border-t border-line pt-4";

export const metadata: Metadata = { title: "Escolas e turmas" };

export default async function RegistriesPage() {
  const prisma = await db();
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "management")) redirect("/");
  await recordJourneyMark(user.id, "cadastros");

  // A coordenação e a gestão veem e cuidam das turmas da própria escola; escola nova é da Secretaria.
  const ownSchool = Boolean(fixedSchoolId(user));
  const schools = await prisma.school.findMany({
    where: schoolScopeWhere(user),
    include: { classes: { orderBy: { name: "asc" } }, _count: { select: { students: { where: { status: "ativo" } } } } },
    orderBy: { name: "asc" },
  });
  const regionOptions = [...new Set([...REGION_OPTIONS, ...schools.map((school) => school.region)])];

  const classCount = schools.reduce((total, school) => total + school.classes.length, 0);
  const studentCount = schools.reduce((total, school) => total + school._count.students, 0);
  const NewSchoolIcon = AREA_ICONS.escolas;

  return (
    <>
      <PageHeader
        title="Escolas e turmas"
        lede={schools.length ? [plural(schools.length, "escola", "escolas"), plural(classCount, "turma", "turmas"), plural(studentCount, "estudante", "estudantes")].join(" · ") : undefined}
        actions={
          <>
            <ButtonLink href="/cadastros/implantacao" variant="quiet" icon={ListChecks}>Implantação</ButtonLink>
            {can(user.role, "editRecord") ? <ButtonLink href="/cadastros/virada" variant="quiet" icon={CalendarCheck}>Virada do ano</ButtonLink> : null}
            <a href="#nova-turma" className={buttonCls(ownSchool ? "primary" : "quiet")}><ACTION_ICONS.criar size={16} aria-hidden /> Nova turma</a>
            {ownSchool ? null : <a href="#nova-escola" className={buttonCls("primary")}><NewSchoolIcon size={16} aria-hidden /> Nova escola</a>}
          </>
        }
      />

      {schools.length === 0 ? (
        <EmptyState title="Nenhuma escola cadastrada" hint="Cadastre a primeira escola abaixo; depois, as turmas." />
      ) : (
        <table className="data-table">
          <caption className="sr-only">{ownSchool ? "Turmas da escola" : "Turmas de cada escola da rede"}</caption>
          <colgroup><col /><col className="w-[24%]" /><col className="w-[20%]" /><col className="w-16" /></colgroup>
          <thead><tr><th scope="col">Turma</th><th scope="col">Ano / série</th><th scope="col">Turno</th><th scope="col"><span className="sr-only">Ações</span></th></tr></thead>
          {schools.map((s) => (
            <tbody key={s.id}>
              <tr className="table-group">
                <th scope="rowgroup" colSpan={4}>
                  <span className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                    <span className="inline-flex items-center gap-2 text-ink"><SchoolIcon size={16} aria-hidden className="shrink-0 text-ink-soft" />{s.name}</span>
                    <span className="text-xs font-normal text-ink-soft"><MapPin size={12} aria-hidden className="mr-1 inline" />{s.region} · {plural(s.classes.length, "turma", "turmas")} · {plural(s._count.students, "estudante", "estudantes")}</span>
                  </span>
                </th>
              </tr>
              {s.classes.length === 0 ? (
                <tr><td colSpan={4} className="text-ink-soft">Nenhuma turma cadastrada nesta escola.</td></tr>
              ) : s.classes.map((c) => {
                const remove = deleteClass.bind(null, c.id);
                return (
                  <tr key={c.id}>
                    <th scope="row">{c.name}</th>
                    <td>{c.gradeYear ?? <><span aria-hidden className="text-ink-soft">—</span><span className="sr-only">Não informado</span></>}</td>
                    <td>{SHIFTS[c.shift] ?? c.shift}</td>
                    <td>
                      <ActionForm action={remove} className="flex justify-end">
                        <IconButton type="submit" label={`Excluir a turma ${c.name} da escola ${s.name}`} icon={ACTION_ICONS.excluir} variant="danger" size="sm" tip="end" />
                      </ActionForm>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          ))}
        </table>
      )}

      <div className={`mt-8 grid gap-5 ${ownSchool ? "max-w-3xl" : "lg:grid-cols-2"}`}>
        {ownSchool ? null : <Card id="nova-escola" className="flex min-w-0 scroll-mt-24 flex-col">
          <SectionTitle><span className="flex items-center gap-2"><SchoolIcon size={16} aria-hidden /> Nova escola</span></SectionTitle>
          <ActionForm action={createSchool} success="Escola salva." className={formCls}>
            <div className={fieldsCls}>
              <div className="min-w-0">
                <label htmlFor="school-name" className={labelCls}>Nome *</label>
                <input id="school-name" name="name" required placeholder="Ex.: EMEF Anísio Teixeira" className={inputCls} />
              </div>
              <ChoiceField name="region" label="Região / território *" options={regionOptions} required otherPlaceholder="Ex.: Distrito Industrial" />
            </div>
            <div className={footerCls}>
              <Link href="/cadastros/importar" className={`mr-auto inline-flex min-h-11 items-center text-sm ${linkCls}`}>Muitas escolas? Importe a planilha</Link>
              <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando a escola…"><Save size={16} aria-hidden /> Salvar escola</PendingButton>
            </div>
          </ActionForm>
        </Card>}

        <Card id="nova-turma" className="flex min-w-0 scroll-mt-24 flex-col">
          <SectionTitle><span className="flex items-center gap-2"><Users size={16} aria-hidden /> Nova turma</span></SectionTitle>
          <ActionForm action={createClass} success="Turma salva." className={formCls}>
            <div className={fieldsCls}>
              <div className="min-w-0">
                <label htmlFor="class-school" className={labelCls}>Escola *</label>
                <select id="class-school" name="schoolId" required className={inputCls}>
                  {schools.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <ChoiceField name="name" label="Nome da turma *" options={CLASS_NAME_OPTIONS} required otherPlaceholder="Ex.: Turma Girassol" />
              <ChoiceField name="gradeYear" label="Ano / série" options={GRADE_YEAR_OPTIONS} placeholder="Escolha (opcional)" otherPlaceholder="Ex.: Multisseriada" />
              <ChoiceField name="shift" label="Turno *" options={shiftOptions} defaultValue="manha" required otherPlaceholder="Ex.: Noite" />
            </div>
            <div className={footerCls}>
              <PendingButton className={BUTTON_CLS.primary} pendingText="Salvando a turma…"><Save size={16} aria-hidden /> Salvar turma</PendingButton>
            </div>
          </ActionForm>
        </Card>
      </div>
    </>
  );
}
