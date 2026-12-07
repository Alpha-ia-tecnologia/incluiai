import Link from "next/link";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { NOT_FOUND_TITLE, titleWithin } from "@/lib/page-title";
import { studentContext, studentForTitle } from "@/lib/page-context";
import { ageFrom, formatDate, formatTime } from "@/lib/dates";
import { studentHasFamilyAccount } from "@/lib/accounts";
import { lastExit } from "@/lib/enrollments";
import { STAGES, SHIFTS } from "@/lib/scale";
import { assignableRoles, can as allowed } from "@/lib/roles";
import { canManageEnrollment } from "@/lib/policy";
import { ShieldCheck } from "lucide-react";
import { Avatar, Badge, IconLink, StatusBadge } from "@/components/ui";
import { MoreMenu } from "@/components/more-menu";
import { linkCls, menuItemCls } from "@/components/form-styles";
import { ACTION_ICONS, PART_ICONS } from "@/components/icons";
import { StudentTabs } from "@/components/student-tabs";
import { StudentHead } from "@/components/student-head";
import { HEAD_PART } from "@/components/student-head-parts";
import { loadRecordHead } from "./head-signature";
import { NextStepActions } from "./next-step-actions";

// As telas da ficha levam o nome do estudante no título: "Plano · Dante Oliveira · IncluiEdu".
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const found = await studentForTitle((await params).id);
  if (!found) return {};
  return { title: "missing" in found ? NOT_FOUND_TITLE : titleWithin(found.name) };
}

export default async function StudentLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const { user, student, grant, can } = await studentContext(id);
  const head = can.edit ? await loadRecordHead(id, student.status) : null;
  const base = `/estudantes/${id}`;
  // Quem já saiu não tem próximo passo: a ficha diz quando e por que encerrou.
  const closed = student.status !== "ativo";
  const exit = closed && can.edit ? await lastExit(id) : null;
  const urgent = head && (head.situation.kind === "late" || head.situation.kind === "warn" || head.situation.kind === "off") ? head.situation : null;
  const giveAccess = head !== null && !closed && canManageEnrollment(user, student) && assignableRoles(user.role).includes("familia") && !(await studentHasFamilyAccount(id));
  const more = [
    { href: `${base}/linha-do-tempo`, label: "Ver a evolução", icon: PART_ICONS.evolucao },
    allowed(user.role, "dossier") ? { href: `${base}/dossie/imprimir`, label: "Imprimir o dossiê", icon: ACTION_ICONS.imprimir } : null,
    { href: `${base}/relatorios`, label: "Relatórios", icon: PART_ICONS.relatorios },
    can.edit ? { href: `${base}/cadastro`, label: "Editar o cadastro", icon: ACTION_ICONS.editar } : null,
    canManageEnrollment(user, student) ? { href: `${base}/autorizacao`, label: "Autorizações da família", icon: ShieldCheck } : null,
    giveAccess ? { href: `/usuarios/nova?perfil=familia&estudante=${id}`, label: "Dar acesso à família", icon: ACTION_ICONS.novaPessoa } : null,
    can.edit ? { href: `${base}/carteirinha`, label: "Carteirinha", icon: PART_ICONS.carteirinha } : null,
  ].filter((item) => item !== null);

  return (
    <>
      <StudentHead>
        <div className="flex min-w-0 flex-wrap items-center gap-x-4 gap-y-2 pb-2 pt-1 sm:gap-y-3 sm:pb-3">
          <IconLink href="/estudantes" label="Voltar para estudantes" icon={ACTION_ICONS.voltar} variant="quiet" tip="right" className="lg:hidden print:hidden" />
          <Avatar name={student.name} hue={student.avatarHue} size="lg" className={`${HEAD_PART.avatar} max-sm:hidden`} />
          <div className="min-w-0 flex-1 basis-64">
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className={`${HEAD_PART.name} font-display text-2xl font-bold leading-tight tracking-tight text-ink`}>{student.name}</h1>
              {urgent ? <StatusBadge kind={urgent.kind} className={HEAD_PART.detail}>{urgent.label}</StatusBadge> : null}
            </div>
            {/* No celular, a linha de dados e a nota de cuidado ficam no alto do Resumo (Dados e contatos). */}
            <p className={`${HEAD_PART.detail} mt-0.5 text-sm text-ink-soft max-sm:hidden`}>
              {ageFrom(student.birthDate)} anos · {student.gradeYear} ({student.className}) · {SHIFTS[student.shift] ?? student.shift} · {STAGES[student.stage] ?? student.stage} · {student.school.name}
            </p>
            {student.accessibilityNotes ? <div className={`${HEAD_PART.detail} mt-1.5 max-sm:hidden`}><Badge tone="mid">{student.accessibilityNotes}</Badge></div> : null}
            {head?.trend ? <div className={HEAD_PART.detail}>{head.trend}</div> : null}
          </div>
          {head?.signature ?? null}
          {head ? (
            <div className={`${HEAD_PART.cta} flex basis-full flex-wrap items-center gap-2 2xl:basis-auto print:hidden`}>
              <MoreMenu text="Mais" label="Mais ações do estudante">
                {more.map((item) => <Link key={item.href} href={item.href} className={menuItemCls}><item.icon size={16} aria-hidden /> {item.label}</Link>)}
              </MoreMenu>
              <NextStepActions actions={closed ? [] : head.actions} planHref={`${base}/ppi`} />
            </div>
          ) : null}
        </div>
        <StudentTabs studentId={student.id} can={{ edit: can.edit, dua: can.dua }} marks={head?.marks ?? {}} />
      </StudentHead>

      {closed ? (
        <p role="status" className="mb-6 rounded-2xl bg-surface-muted px-4 py-3 text-sm leading-relaxed text-ink">
          <span className="font-medium">Acompanhamento encerrado{exit ? ` em ${formatDate(exit.date)}` : ""}.</span>{exit ? ` ${exit.label}.` : ""} O histórico continua aqui.
          {can.edit ? <> <Link href={`${base}/cadastro#matricula`} className={linkCls}>Ver a matrícula</Link></> : null}
        </p>
      ) : null}

      {grant ? (
        <p role="status" className="mb-6 rounded-2xl bg-amber-soft px-4 py-3 text-sm leading-relaxed text-amber">
          Acesso de leitura com motivo registrado, válido até {formatTime(grant.expiresAt)}. A família vê este acesso; a Secretaria não altera a ficha.
        </p>
      ) : null}

      {children}
    </>
  );
}
