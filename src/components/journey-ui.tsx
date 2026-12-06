import Link from "next/link";
import { ArrowRight, Route } from "lucide-react";
import { Character } from "@/components/character";
import { PendingButton } from "@/components/pending-button";
import { ActionForm } from "@/components/action-form";
import { dismissWelcome, startJourney } from "@/actions/journey";
import type { ChapterTone, Journey } from "@/lib/user-journey";
import { percentOf } from "@/lib/series";
import { RingStat } from "@/components/viz/charts";

// O texto *-ink sobre o *-soft correspondente passa de 4.5:1 (ver a paleta em globals.css).
export const CHAPTER_CLASSES: Record<ChapterTone, { soft: string; ink: string; solid: string }> = {
  rose: { soft: "bg-rose-soft", ink: "text-rose-ink", solid: "bg-rose-ink" },
  sky: { soft: "bg-sky-soft", ink: "text-sky-ink", solid: "bg-sky-ink" },
  peach: { soft: "bg-peach-soft", ink: "text-peach-ink", solid: "bg-peach-ink" },
  teal: { soft: "bg-teal-soft", ink: "text-teal-ink", solid: "bg-teal-ink" },
  sage: { soft: "bg-sage-soft", ink: "text-sage-ink", solid: "bg-sage-ink" },
  lilac: { soft: "bg-lilac-soft", ink: "text-brand-strong", solid: "bg-brand" },
};

// Progresso, não categoria: concluído na cor de ação, o capítulo de agora num tom dela, o resto na linha
// (como nas boas-vindas). A cor de cada capítulo fica nos cartões da Jornada.
export function JourneyBar({ journey }: { journey: Journey }) {
  return (
    <div className="flex gap-1" aria-hidden>
      {journey.chapters.map((chapter) => (
        <span key={chapter.key} className={`h-2 flex-1 rounded-full ${chapter.done ? "bg-action" : chapter.status === "agora" ? "bg-action/45" : "bg-line/70"}`} />
      ))}
    </div>
  );
}

// Só no primeiro dia (showsWelcome). No celular, curtas: sem o parágrafo (a barra de capítulos e o
// "Próximo" já dizem o caminho) e com menos espaço, para as Pendências ficarem na primeira tela.
export function JourneyWelcome({ journey, hero = false }: { journey: Journey; hero?: boolean }) {
  const next = journey.current;
  const total = journey.chapters.length;
  return (
    <section aria-labelledby="boas-vindas-titulo" className={`mb-5 overflow-hidden rounded-3xl p-5 sm:mb-7 sm:p-7 print:hidden ${hero ? "surface-navy" : "border border-line bg-paper-raised"}`}>
      <div className="flex items-start gap-5">
        <div className="min-w-0 flex-1">
          <h2 id="boas-vindas-titulo" className="font-display text-2xl font-medium leading-tight tracking-tight sm:text-3xl text-surface-ink">{journey.welcome.headline}</h2>
          <p className="mt-2 hidden max-w-2xl text-sm leading-relaxed text-surface-ink-soft sm:block sm:text-base">{journey.welcome.text}</p>
          {total ? (
            <div className="mt-4 max-w-md sm:mt-5">
              <div className="flex gap-1" aria-hidden>
                {journey.chapters.map((chapter) => (
                  <span key={chapter.key} className={`h-1.5 flex-1 rounded-full ${chapter.done ? "bg-action" : chapter === next ? "bg-action/45" : "bg-surface-line"}`} />
                ))}
              </div>
              <p className="mt-2 text-sm text-surface-ink-soft">{journey.completed} de {total} capítulos concluídos</p>
              {next ? <p className="mt-2 text-base font-medium leading-snug text-surface-ink sm:mt-3">Próximo: {next.title}</p> : null}
            </div>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-2 sm:mt-5">
            {total ? (
              <ActionForm action={startJourney.bind(null, next?.action.href ?? "/jornada")}>
                <PendingButton className="task-action" pendingText="Abrindo o capítulo...">{next ? next.action.label : "Ver minha jornada"} <ArrowRight size={16} aria-hidden /></PendingButton>
              </ActionForm>
            ) : null}
            <ActionForm action={dismissWelcome}>
              <button type="submit" className="min-h-12 rounded-xl px-4 text-sm text-surface-ink-soft underline-offset-4 hover:text-surface-ink hover:underline">Agora não</button>
            </ActionForm>
          </div>
        </div>
        {hero ? <Character variant={journey.character} className="hidden w-36 sm:block xl:w-44" /> : null}
      </div>
    </section>
  );
}

export function JourneyProgress({ journey, layout = "card" }: { journey: Journey; layout?: "card" | "strip" }) {
  if (!journey.chapters.length) return null;
  const current = journey.current;
  const total = journey.chapters.length;
  const summary = `${journey.completed} de ${total} capítulos`;
  if (layout === "strip") {
    return (
      <section aria-label="Sua jornada" className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-paper-raised px-4 py-3.5 sm:px-5 print:hidden">
        <div className="min-w-[180px] flex-1">
          <p className="flex items-center gap-2 text-sm font-medium text-brand-strong"><Route size={14} aria-hidden /> Sua jornada · {summary}</p>
          <p className="mt-1 text-sm font-medium text-ink">{current ? `Próximo: ${current.title}` : journey.completed < total ? "Você está em dia. O restante aguarda a outra parte." : "Todos os capítulos concluídos. A história continua a cada semana."}</p>
          <div className="mt-2 max-w-sm"><JourneyBar journey={journey} /></div>
        </div>
        <div className="flex flex-wrap gap-2">
          {current ? <Link href={current.action.href} className="task-action !min-h-11 !py-2">{current.action.label} <ArrowRight size={16} aria-hidden /></Link> : null}
          <Link href="/jornada" className="task-action task-action-secondary !min-h-11 !py-2">Ver minha jornada</Link>
        </div>
      </section>
    );
  }
  return (
    <section aria-labelledby="jornada-resumo-titulo" className="rounded-2xl bg-paper-raised p-5">
      <div className="flex min-w-0 items-center gap-4">
        <RingStat id="jornada-resumo" value={percentOf(journey.completed, total)} label="Capítulos concluídos da jornada" size={76}>
          <span className="font-display font-bold text-xl leading-none text-ink tabular-nums">{journey.completed}<span className="text-sm text-ink-soft">/{total}</span></span>
        </RingStat>
        <div className="min-w-0">
          <h2 id="jornada-resumo-titulo" className="text-base font-medium leading-snug">{journey.title}</h2>
          <p className="mt-1 text-sm text-ink-soft">{summary} concluídos</p>
        </div>
      </div>
      {current ? (
        <>
          <p className="mt-4 text-sm font-medium leading-snug text-ink">Próximo: {current.title}</p>
          <Link href={current.action.href} className="task-action task-action-secondary mt-3 !min-h-11 !py-2">{current.action.label} <ArrowRight size={16} aria-hidden /></Link>
        </>
      ) : <p className="mt-4 text-sm leading-relaxed text-ink-soft">{journey.completed < total ? "Você está em dia. O restante aguarda a outra parte." : "Todos os capítulos concluídos. A história continua a cada aula registrada."}</p>}
      <Link href="/jornada" className="mt-2 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-strong">Ver a história completa <ArrowRight size={16} aria-hidden /></Link>
    </section>
  );
}

/** Início da equipe: a jornada como "Primeiros passos", discreta, e só enquanto falta capítulo. */
export function JourneyFirstSteps({ journey, className = "" }: { journey: Journey; className?: string }) {
  const total = journey.chapters.length;
  if (!total || journey.completed >= total) return null;
  const current = journey.current;
  return (
    <section aria-labelledby="primeiros-passos-titulo" className={`rounded-2xl border border-line bg-paper-raised p-5 print:hidden ${className}`}>
      <div className="mb-3 flex items-baseline justify-between gap-3">
        <h2 id="primeiros-passos-titulo" className="text-base font-medium text-ink">Primeiros passos</h2>
        <span className="text-sm tabular-nums text-ink-soft">{journey.completed} de {total}</span>
      </div>
      <JourneyBar journey={journey} />
      <p className="mt-3 text-sm leading-snug text-ink">{current ? `Próximo: ${current.title}` : "Você está em dia. O restante aguarda a outra parte."}</p>
      <div className="mt-2 flex flex-wrap gap-x-4">
        {current ? <Link href={current.action.href} className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-action-ink hover:underline">{current.action.label} <ArrowRight size={15} aria-hidden /></Link> : null}
        <Link href="/jornada" className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-ink-soft hover:text-ink hover:underline"><Route size={15} aria-hidden /> Minha jornada</Link>
      </div>
    </section>
  );
}
