import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ChevronDown } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { plural } from "@/lib/format";
import { ROLLOUT_TARGET, type RolloutStep, type SchoolRollout } from "@/lib/rollout";
import { loadRollout } from "@/lib/school-rollout";
import { BackLink } from "@/components/back-link";
import { linkCls } from "@/components/form-styles";
import { ButtonLink, Card, EmptyState, PageHeader, StatusBadge } from "@/components/ui";
import { DataBoard, StatTile } from "@/components/viz/cards";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Implantação" };

const KIND_LABEL: Record<RolloutStep["kind"], string> = { done: "Feito", doing: "Em andamento", todo: "A fazer" };

function Track({ steps }: { steps: RolloutStep[] }) {
  return (
    <span className="flex gap-[3px]" aria-hidden>
      {steps.map((step) => <span key={step.key} className={`h-1.5 w-4 rounded-full ${step.kind === "done" ? "bg-brand" : step.kind === "doing" ? "bg-paper-raised inset-ring-[1.5px] inset-ring-brand" : "bg-line"}`} />)}
    </span>
  );
}

function Steps({ school }: { school: SchoolRollout }) {
  return (
    <ol className="grid">
      {school.steps.map((step) => (
        <li key={step.key} data-passo={step.key} className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line py-2.5 first:border-t-0">
          <span className="w-32 shrink-0"><StatusBadge kind={step.kind}>{KIND_LABEL[step.kind]}</StatusBadge></span>
          <span className="min-w-0 flex-1 basis-52 text-sm"><span className="font-medium text-ink">{step.label}</span> <span className="block text-ink-soft">{step.detail}</span></span>
          {step.kind === "done" ? null : step.href ? (
            <Link href={step.href} className={`inline-flex min-h-11 items-center gap-1.5 text-sm ${linkCls}`}>{step.action}<span className="sr-only"> ({school.name})</span> <ArrowRight size={14} aria-hidden /></Link>
          ) : <span className="text-sm text-ink-soft">Feito pela escola</span>}
        </li>
      ))}
    </ol>
  );
}

export default async function RolloutPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "management")) redirect("/");
  const schools = await loadRollout(user);
  const own = can(user.role, "editRecord");
  const ready = schools.filter((school) => !school.next).length;
  const waiting = schools.filter((school) => school.steps.every((step) => step.kind === "todo")).length;

  return (
    <>
      <BackLink href="/cadastros">Escolas e turmas</BackLink>
      <PageHeader
        title="Implantação"
        lede={own && schools[0] ? `${schools[0].name} · ${schools[0].done} de ${schools[0].steps.length} passos feitos` : "O que falta para cada escola usar a plataforma, na ordem em que se faz."}
        actions={own ? undefined : <ButtonLink href="/cadastros/importar" variant="quiet">Importar escolas</ButtonLink>}
      />
      {!schools.length ? <EmptyState title="Nenhuma escola cadastrada" hint="Comece importando a planilha de escolas da rede." /> : own ? (
        <Card className="max-w-3xl"><Steps school={schools[0]} /></Card>
      ) : (
        <div className="grid gap-6">
          <DataBoard className="sm:grid-cols-3">
            <StatTile label="Escolas prontas" value={ready} hint={`de ${plural(schools.length, "escola", "escolas")}`} />
            <StatTile label="Em andamento" value={schools.length - ready - waiting} />
            <StatTile label="Ainda não começaram" value={waiting} />
          </DataBoard>
          <div className="grid gap-2">
            {schools.map((school) => (
              <details key={school.id} data-escola={school.id} className="group rounded-2xl border border-line bg-paper-raised px-4">
                <summary className="flex min-h-14 cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-1 py-3 [&::-webkit-details-marker]:hidden">
                  <span className="min-w-0 flex-1 basis-48 text-sm font-medium text-ink">{school.name}</span>
                  <span className="inline-flex items-center gap-3 text-sm tabular-nums text-ink-soft"><Track steps={school.steps} />{school.done} de {school.steps.length}</span>
                  <span className="basis-52 text-sm text-ink-soft">{school.next ? <>Próximo: {school.next.label}</> : "Pronta"}</span>
                  <ChevronDown size={16} aria-hidden className="shrink-0 text-ink-soft transition-transform group-open:rotate-180 motion-reduce:transition-none" />
                </summary>
                <div className="border-t border-line py-2"><Steps school={school} /></div>
              </details>
            ))}
          </div>
        </div>
      )}
      <p className="mt-4 max-w-3xl text-sm text-ink-soft">Famílias e autorizações contam como feitas a partir de {ROLLOUT_TARGET}% dos estudantes.</p>
    </>
  );
}
