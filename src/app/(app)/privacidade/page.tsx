import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { ChevronDown, FileText, Send, Trash2 } from "lucide-react";
import { answerDataRequest, eliminateData } from "@/actions/privacy";
import { getCurrentUser } from "@/lib/auth";
import { formatDate, isoToBr } from "@/lib/dates";
import { plural } from "@/lib/format";
import { redirectToLogin } from "@/lib/login-redirect";
import { canSeePrivacyCenter, canSetPrivacy, privacyCenter } from "@/lib/privacy";
import { ANSWER_MAX, COPY_DAYS, requestLabel, requestStatus } from "@/lib/privacy-core";
import { can } from "@/lib/roles";
import { param, type SearchParams } from "@/lib/search-params";
import { ActionForm } from "@/components/action-form";
import { CreatedNotice } from "@/components/created-notice";
import { Field } from "@/components/form-kit";
import { BUTTON_CLS, choiceCls, inputCls, linkCls, textareaCls } from "@/components/form-styles";
import { ACTION_ICONS } from "@/components/icons";
import { JustifiedAccessList } from "@/components/justified-access";
import { PendingButton } from "@/components/pending-button";
import { ButtonLink, Card, PageHeader, SectionTitle, StatusBadge } from "@/components/ui";

export const metadata: Metadata = { title: "Central de privacidade" };

const ACCESSES_SHOWN = 4;
const summaryCls = "flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden";
const chevron = <ChevronDown size={16} aria-hidden className="shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none" />;

type Center = Awaited<ReturnType<typeof privacyCenter>>;
type RequestRow = Center["open"][number];
type ClosedRow = Center["closed"][number];

/** Pedidos das famílias, acessos justificados e guarda de quem saiu: a LGPD da rede num lugar só. */
export default async function PrivacyCenterPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!canSeePrivacyCenter(user)) redirect("/");
  const center = await privacyCenter(user);
  const { settings } = center;
  const named = can(user.role, "seeNames");
  const sets = canSetPrivacy(user);
  const over = center.closed.filter((student) => student.guard?.over);
  const kept = center.closed.filter((student) => !student.guard?.over);

  return (
    <>
      <PageHeader
        title="Central de privacidade"
        lede="Os pedidos das famílias sobre os dados, os acessos justificados e a guarda de quem saiu (LGPD)."
        actions={sets
          ? <ButtonLink href="/privacidade/aviso" variant="secondary" icon={ACTION_ICONS.editar}>Aviso e encarregado</ButtonLink>
          : <a href="/aviso-de-privacidade" target="_blank" rel="noreferrer" className={BUTTON_CLS.quiet}>Ver o aviso<span className="sr-only"> (abre em outra aba)</span></a>}
      />
      {param((await searchParams).aviso) === "eliminado" ? <CreatedNotice>Dados eliminados. Ficou só o registro de que aconteceu, sem o nome.</CreatedNotice> : null}
      {settings.dpoName ? null : (
        <p role="note" className="mb-5 rounded-2xl bg-amber-soft px-4 py-3 text-sm leading-relaxed text-amber">
          {sets ? <>Falta informar o encarregado de dados do município. <Link href="/privacidade/aviso" className="font-medium underline underline-offset-4">Informar agora</Link></> : "A Secretaria ainda não informou o encarregado de dados do município."}
        </p>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <Card id="pedidos" className="min-w-0 scroll-mt-24">
          <SectionTitle>Pedidos das famílias</SectionTitle>
          {center.open.length
            ? <ul className="-mt-2 divide-y divide-line">{center.open.map((request) => <OpenRequest key={request.id} request={request} linked={named} />)}</ul>
            : <p className="text-sm leading-relaxed text-ink-soft">Nenhum pedido em aberto. A família pede no portal, e o prazo para responder é de {plural(settings.requestDays, "dia", "dias")}.</p>}
          {center.answered.length ? (
            <details className="group mt-4 border-t border-line pt-2">
              <summary className={summaryCls}>Respondidos ({center.answered.length}) {chevron}</summary>
              <ul className="divide-y divide-line">
                {center.answered.map((request) => (
                  <li key={request.id} className="min-w-0 py-4">
                    <RequestHead request={request} linked={named} />
                    <p className="mt-2 whitespace-pre-line rounded-xl bg-surface-muted px-3 py-2 text-sm leading-relaxed text-ink">{request.answer}</p>
                    {request.answeredAt ? <p className="mt-1 text-sm text-ink-soft">{request.answeredBy}, {formatDate(request.answeredAt)}</p> : null}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
        </Card>

        <div className="grid min-w-0 gap-5">
          <Card id="acessos" className="min-w-0 scroll-mt-24">
            <SectionTitle>Acessos justificados nos últimos 90 dias</SectionTitle>
            {center.accesses.length
              ? <div className="-mt-3"><JustifiedAccessList rows={center.accesses.slice(0, ACCESSES_SHOWN)} linked={named} /></div>
              : <p className="text-sm leading-relaxed text-ink-soft">Ninguém de fora da escola abriu a ficha de um estudante.</p>}
            <p className="mt-3"><Link href="/privacidade/acessos" className={`${linkCls} inline-flex min-h-11 items-center text-sm`}>{center.accesses.length > ACCESSES_SHOWN ? `Ver os ${center.accesses.length} acessos` : "Ver o relatório"}</Link></p>
          </Card>

          <Card id="encerrados" className="min-w-0 scroll-mt-24">
            <SectionTitle>Guarda de quem saiu</SectionTitle>
            <p className="text-sm leading-relaxed text-ink">
              {settings.guardYears
                ? `Os dados ficam guardados por ${plural(settings.guardYears, "ano", "anos")} depois da saída. Passado o prazo, a escola pode eliminar.`
                : "A rede ainda não definiu por quanto tempo guardar os dados de quem saiu. Até lá, nada é eliminado."}
              {!settings.guardYears && sets ? <> <Link href="/privacidade/aviso" className={linkCls}>Definir o prazo</Link></> : null}
            </p>
            {over.length ? (
              <>
                <h3 className="mt-5 text-sm font-medium text-ink">Prazo terminado ({over.length})</h3>
                <ul className="divide-y divide-line">{over.map((student) => <li key={student.id} className="py-3"><ClosedLine student={student} linked={named} />{student.canEliminate && student.name ? <Eliminate student={student} name={student.name} /> : null}</li>)}</ul>
              </>
            ) : null}
            {kept.length ? (
              <details className="group mt-3">
                <summary className={summaryCls}>{over.length ? "Ainda no prazo" : "Quem saiu"} ({kept.length}) {chevron}</summary>
                <ul className="divide-y divide-line">{kept.map((student) => <li key={student.id} className="py-3"><ClosedLine student={student} linked={named} /></li>)}</ul>
              </details>
            ) : null}
            {center.eliminations ? <p className="mt-3 text-sm text-ink-soft">{plural(center.eliminations, "ficha eliminada", "fichas eliminadas")} até hoje.</p> : null}
          </Card>
        </div>
      </div>
    </>
  );
}

function StudentLine({ student, linked, children }: { student: { id: string; name: string | null; school: string }; linked: boolean; children?: ReactNode }) {
  return (
    <p className="text-sm text-ink-soft">
      {student.name && linked ? <Link href={`/estudantes/${student.id}`} className="font-medium text-ink underline underline-offset-4">{student.name}</Link> : null}
      {student.name ? " · " : "Estudante da "}{student.school}{children}
    </p>
  );
}

function RequestHead({ request, linked }: { request: RequestRow; linked: boolean }) {
  const status = requestStatus(request);
  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1.5">
        <p className="text-sm font-medium text-ink">{requestLabel(request.kind)}</p>
        <StatusBadge kind={status.kind}>{status.label}</StatusBadge>
      </div>
      <StudentLine student={request.student} linked={linked} />
      {request.text ? <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-ink">{request.text}</p> : null}
      <p className="mt-1 text-sm text-ink-soft">Pedido {request.authorName ? `por ${request.authorName} ` : ""}em {formatDate(request.createdAt)}</p>
    </>
  );
}

function OpenRequest({ request, linked }: { request: RequestRow; linked: boolean }) {
  const copy = request.kind === "copia";
  return (
    <li data-pedido={request.kind} className="min-w-0 py-4">
      <RequestHead request={request} linked={linked} />
      <div className="mt-2 flex flex-wrap items-start gap-x-5 gap-y-1">
        {copy && linked ? <Link href={`/estudantes/${request.student.id}/copia`} className={`${linkCls} inline-flex min-h-11 items-center gap-1.5 text-sm`}><FileText size={16} aria-hidden /> Conferir a cópia</Link> : null}
        {linked ? null : <Link href={`/acesso-nominal/${request.student.id}`} className={`${linkCls} inline-flex min-h-11 items-center text-sm`}>Abrir a ficha com justificativa</Link>}
        {request.canAnswer ? (
          <details className="group min-w-0 open:basis-full">
            <summary className={summaryCls}>Responder {chevron}</summary>
            <ActionForm action={answerDataRequest.bind(null, request.id)} className="mt-2 grid gap-4">
              <fieldset className="grid gap-2 sm:grid-cols-2">
                <legend className="sr-only">O pedido foi atendido?</legend>
                <label className={choiceCls}><input type="radio" name="outcome" value="atendido" required className="size-4 shrink-0 accent-[var(--brand)]" /> Atendido</label>
                <label className={choiceCls}><input type="radio" name="outcome" value="nao_atendido" required className="size-4 shrink-0 accent-[var(--brand)]" /> Não atendido</label>
              </fieldset>
              <Field id={`resposta-${request.id}`} label="Resposta à família" hint={copy ? `Atendido, a cópia abre no portal da família por ${COPY_DAYS} dias.` : "O que foi feito ou, se não deu para atender, o motivo."}>
                {(control) => <textarea {...control} name="text" rows={3} required maxLength={ANSWER_MAX} className={textareaCls} />}
              </Field>
              <div><PendingButton className={BUTTON_CLS.primary} pendingText="Enviando…"><Send size={16} aria-hidden /> Enviar a resposta</PendingButton></div>
            </ActionForm>
          </details>
        ) : null}
      </div>
    </li>
  );
}

function ClosedLine({ student, linked }: { student: ClosedRow; linked: boolean }) {
  return (
    <>
      <StudentLine student={student} linked={linked} />
      <p className="text-sm text-ink-soft">
        {student.exitAt ? `Saída em ${formatDate(student.exitAt)}` : "Sem data de saída registrada"}
        {student.guard ? ` · ${student.guard.over ? "prazo até" : "guardar até"} ${isoToBr(student.guard.until)}` : ""}
      </p>
    </>
  );
}

function Eliminate({ student, name }: { student: ClosedRow; name: string }) {
  return (
    <details className="group mt-1">
      <summary className={summaryCls}>Eliminar os dados<span className="sr-only"> de {name}</span> {chevron}</summary>
      <ActionForm action={eliminateData.bind(null, student.id)} className="mt-1 grid gap-3 rounded-xl border border-line p-4">
        <p className="text-sm leading-relaxed text-ink">A ficha inteira é apagada e não volta: cadastro, planos, registros, relatórios e documentos. Se a família precisar, entregue antes uma cópia: <Link href={`/estudantes/${student.id}/copia`} className={linkCls}>abrir a cópia</Link>.</p>
        <Field id={`eliminar-${student.id}`} label={`Para confirmar, escreva o nome: ${name}`}>{(control) => <input {...control} name="name" required autoComplete="off" className={inputCls} />}</Field>
        <div><PendingButton className={BUTTON_CLS.dangerOutline} pendingText="Eliminando…"><Trash2 size={16} aria-hidden /> Eliminar os dados</PendingButton></div>
      </ActionForm>
    </details>
  );
}
