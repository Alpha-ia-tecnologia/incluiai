import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { recordJourneyMark } from "@/lib/user-journey";
import { redirect } from "next/navigation";
import { searchResources } from "@/lib/resources";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { Card, Badge, EmptyState, PageHeader } from "@/components/ui";
import { labelCls, BUTTON_CLS } from "@/components/form-styles";
import { STAGES } from "@/lib/scale";
import { COMPLEXITY_LABELS, RESOURCE_TYPES, resourcePresentation, resourceTypeLabel } from "@/lib/resource-bank";
import { Search, ListChecks, ListFilter, X } from "lucide-react";
import { plural } from "@/lib/format";
import { percentOf } from "@/lib/series";
import { redirectToLogin } from "@/lib/login-redirect";

const TYPE_COLORS: Record<string, string> = {
  plano_de_aula: "bg-sage-soft",
  atividade: "bg-teal-soft",
  caa: "bg-sky-soft",
  tecnologia_assistiva: "bg-rose-soft",
  video_formacao: "bg-peach-soft",
  experiencia_exitosa: "bg-brand-soft",
};

export const metadata: Metadata = { title: "Banco de recursos" };

export default async function ResourcesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; etapa?: string; tipo?: string }>;
}) {
  const filters = await searchParams;
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!can(user.role, "pedagogical")) redirect("/");
  await recordJourneyMark(user.id, "recursos");
  const q = filters.q?.trim() ?? "";
  const resources = await searchResources({ q, stage: filters.etapa, type: filters.tipo });

  return (
    <>
      <PageHeader title="Banco de recursos" lede="Banco municipal de atividades e adaptações." />

      <Card className="mb-8">
        <form className="grid items-end gap-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_10rem_12rem_auto]">
          <div className="min-w-0">
            <label htmlFor="q" className={labelCls}>Buscar por título, habilidade ou acessibilidade</label>
            <div className="relative">
              <Search size={16} className="pointer-events-none absolute left-4 top-3.5 text-ink-soft" aria-hidden />
              <input
                id="q"
                name="q"
                defaultValue={q}
                className="h-11 w-full rounded-xl border border-line bg-paper py-2.5 pl-11 pr-4 text-sm text-ink"
              />
            </div>
          </div>
          <div>
            <label htmlFor="etapa" className={labelCls}>Etapa</label>
            <select id="etapa" name="etapa" defaultValue={filters.etapa ?? ""} className="h-11 w-full rounded-xl border border-line bg-paper px-4 py-2.5 text-sm text-ink">
              <option value="">Todas</option>
              {Object.entries(STAGES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tipo" className={labelCls}>Tipo de recurso</label>
            <select id="tipo" name="tipo" defaultValue={filters.tipo ?? ""} className="h-11 w-full rounded-xl border border-line bg-paper px-4 py-2.5 text-sm text-ink">
              <option value="">Todos</option>
              {Object.entries(RESOURCE_TYPES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </div>
          <div className="flex items-end gap-2">
            <button type="submit" className={BUTTON_CLS.quiet}><ListFilter size={16} aria-hidden /> Filtrar</button>
            <Link href="/recursos" className={BUTTON_CLS.ghost}><X size={16} aria-hidden /> Limpar</Link>
          </div>
        </form>
      </Card>
      {resources.length === 0 ? (
        q || filters.etapa || filters.tipo ? (
          <EmptyState title="Nenhum recurso encontrado" hint="Ajuste ou limpe os filtros para ver o catálogo completo." />
        ) : (
          <EmptyState title="O banco de recursos ainda está vazio" hint="Os recursos aparecem aqui assim que o catálogo da rede for carregado." />
        )
      ) : (
        <div>
          <div className="mb-4">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="text-base font-medium text-ink">Explore os recursos</h2>
              <span className="text-sm text-ink-soft">{resources.length} {resources.length === 1 ? "recurso disponível" : "recursos disponíveis"} · fotografias ilustrativas</span>
            </div>
          </div>
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {resources.map((r) => {
              const successRate = percentOf(r.positiveOutcomes, r.timesUsed);
              const photo = resourcePresentation(r);
              return (
                <Link key={r.id} href={`/recursos/${r.id}`} className={`group flex h-full flex-col overflow-hidden rounded-3xl text-ink transition duration-200 hover:-translate-y-1 hover:shadow-e2 ${TYPE_COLORS[r.resourceType] ?? "bg-surface-muted"}`}>
                  <Image src={photo.image} alt="" width={1000} height={750} sizes="(min-width: 1280px) 30vw, (min-width: 768px) 45vw, 100vw" className="aspect-[3/2] w-full bg-surface-muted object-cover" />
                  <div className="flex flex-1 flex-col p-6">
                    <h3 className="max-w-lg text-xl font-medium leading-snug tracking-tight text-ink">{r.title}</h3>
                    <p className="mb-5 mt-2 line-clamp-3 text-sm leading-relaxed text-ink/75">{r.description}</p>
                    <div className="mt-auto flex flex-wrap gap-1.5">
                      <Badge>{resourceTypeLabel(r.resourceType)}</Badge>
                      <Badge>{STAGES[r.stage] ?? r.stage}</Badge>
                      <Badge>{r.skillArea}</Badge>
                      <Badge>{r.accessibilityNeed}</Badge>
                      <Badge>{COMPLEXITY_LABELS[r.complexity] ?? r.complexity}</Badge>
                    </div>
                    {/* O uso na rede dito uma vez: a boa resposta e em quantas aplicações, ou que ainda não houve. */}
                    <div className="mt-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1 border-t border-ink/10 pt-4 text-sm">
                      {successRate === null
                        ? <p className="text-ink/75">Ainda sem aplicações na rede</p>
                        : <p className="font-medium text-ink">{successRate}% de boa resposta<span className="block font-normal tabular-nums text-ink/75">em {plural(r.timesUsed, "aplicação", "aplicações")} na rede</span></p>}
                      <p className="inline-flex items-center gap-1.5 text-ink/75"><ListChecks size={14} aria-hidden /> {plural(r._count.activities, "atividade", "atividades")}</p>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
