import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { supportInfo, type Tone } from "@/lib/scale";
import { hueOf, initialsOf } from "@/lib/format";
import type { CharacterVariant } from "@/lib/characters";
import { Character } from "./character";
import { buttonCls, iconButtonCls, type ButtonSize, type ButtonVariant } from "./form-styles";
import { EMPTY_ICON, STATUS_ICONS, type StatusKind } from "./icons";

// Cabeçalho padrão das telas da equipe: título sóbrio, uma linha dizendo para que
// serve a tela e as ações à direita (a principal por último; as raras no "Mais").
/** crumb: o nome curto da página no caminho do topo, quando o título é uma pergunta ou frase longa. */
export function PageHeader({ title, lede, actions, level = 1, crumb, children }: { title: string; lede?: ReactNode; actions?: ReactNode; level?: 1 | 2; crumb?: string; children?: ReactNode }) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="page-header mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0 max-w-3xl">
        <Heading data-crumb={crumb} className={level === 1
          ? "font-display text-2xl font-bold leading-tight tracking-tight text-ink sm:text-3xl"
          : "font-display text-xl font-semibold leading-tight tracking-tight text-ink sm:text-2xl"}>{title}</Heading>
        {lede ? <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">{lede}</p> : null}
        {children ? <div className="mt-3">{children}</div> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

const HERO_LAYOUT = {
  page: { section: "mb-8 gap-y-3 p-5 sm:items-center sm:gap-x-8 sm:p-8", title: "text-2xl", actions: "mt-5", character: "w-14 sm:w-32 lg:w-40" },
  standalone: { section: "mx-auto w-full max-w-3xl items-center gap-6 p-6 sm:p-10", title: "text-3xl", actions: "mt-6", character: "w-28 justify-self-center sm:w-40" },
};

export function PageHero({ title, lede, eyebrow, character, actions, children, preload = false, standalone = false }: {
  title: string;
  lede?: ReactNode;
  eyebrow?: ReactNode;
  character: CharacterVariant;
  actions?: ReactNode;
  children?: ReactNode;
  preload?: boolean;
  standalone?: boolean;
}) {
  const layout = HERO_LAYOUT[standalone ? "standalone" : "page"];
  return (
    <section className={`page-hero surface-navy grid min-w-0 rounded-3xl sm:grid-cols-[minmax(0,1fr)_auto] ${layout.section}`}>
      <div className="min-w-0 sm:row-start-1">
        {eyebrow ? <p className="mb-2 flex items-center gap-2 text-sm font-medium text-on-navy-soft">{eyebrow}</p> : null}
        <h1 className={`font-display ${layout.title} font-bold leading-[1.15] tracking-tight text-on-navy sm:text-4xl`}>{title}</h1>
        {lede ? <div className="mt-3 max-w-2xl text-sm leading-relaxed text-on-navy-soft sm:text-base">{lede}</div> : null}
        {actions ? <div className={`${layout.actions} flex flex-wrap gap-2`}>{actions}</div> : null}
        {children ? <div className="mt-5">{children}</div> : null}
      </div>
      <Character variant={character} className={`row-start-1 sm:col-start-2 ${layout.character}`} preload={preload} />
    </section>
  );
}

export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <div id={id} className={`ui-card ${className}`}>
      {children}
    </div>
  );
}

/** Título de cartão (16 px). Para o título de uma seção da página, fora de cartão, use `SectionHeading`. */
export function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="mb-4 text-base font-medium tracking-tight text-ink">
      {children}
    </h2>
  );
}

/** Título de seção da página, fora de cartão: 20 px, peso 500, o mesmo em toda aba. */
export function SectionHeading({ id, children, className = "mb-4" }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <h2 id={id} className={`text-xl font-medium tracking-tight text-ink ${className}`}>
      {children}
    </h2>
  );
}

const BADGE_TONES: Record<Tone, string> = {
  info: "bg-brand-soft text-brand-strong",
  mid: "bg-amber-soft text-amber",
  alert: "bg-coral-soft text-coral",
  good: "bg-green-soft text-green",
  neutral: "bg-line/60 text-ink-soft",
  sky: "bg-sky-soft text-sky-ink",
  teal: "bg-teal-soft text-teal-ink",
  peach: "bg-peach-soft text-peach-ink",
  sage: "bg-sage-soft text-sage-ink",
  rose: "bg-rose-soft text-rose-ink",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${BADGE_TONES[tone]}`}>
      {children}
    </span>
  );
}

export function SupportPill({ level }: { level: number }) {
  return <Badge tone="info">{supportInfo(level).label}</Badge>;
}

export function AIDisclaimer() {
  return (
    <p className="mt-3 rounded-xl bg-amber-soft px-3 py-2 text-sm leading-relaxed text-amber">
      Sugestão para análise do profissional — não substitui avaliação pedagógica ou clínica.
    </p>
  );
}

/**
 * Estado vazio: ícone de 24 px em círculo suave, título, dica e ação. O
 * personagem só entra onde a tela é da família, da terapeuta ou da jornada.
 */
export function EmptyState({ title, hint, icon: Icon = EMPTY_ICON, character, action }: { title: string; hint?: string; icon?: LucideIcon; character?: CharacterVariant; action?: ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-surface-muted/40 px-6 py-12 text-center">
      {character
        ? <Character variant={character} className="mx-auto mb-4 w-24" />
        : <span className="mx-auto mb-4 flex size-12 items-center justify-center rounded-full bg-action-soft text-action-ink"><Icon size={24} aria-hidden /></span>}
      <p className="font-medium text-ink">{title}</p>
      {hint ? <p className="mx-auto mt-1 max-w-md text-sm text-ink-soft">{hint}</p> : null}
      {action ? <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div> : null}
    </div>
  );
}

export function ButtonLink({ href, variant = "primary", size = "md", icon: Icon, className = "", children, ...rest }: Omit<ComponentProps<typeof Link>, "className" | "children"> & { href: string; variant?: ButtonVariant; size?: ButtonSize; icon?: LucideIcon; className?: string; children: ReactNode }) {
  return <Link href={href} className={`${buttonCls(variant, size)} ${className}`} {...rest}>{Icon ? <Icon size={size === "lg" ? 18 : 16} aria-hidden /> : null}{children}</Link>;
}

type TipSide = "top" | "bottom" | "end" | "right";
const ICON_PX: Record<ButtonSize, number> = { sm: 16, md: 18, lg: 20 };

/** Botão só com o ícone: o nome vai no aria-label e numa dica (mouse e teclado). */
export function IconButton({ label, icon: Icon, variant = "ghost", size = "md", tip = "top", className = "", type = "button", ...rest }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & { label: string; icon: LucideIcon; variant?: ButtonVariant; size?: ButtonSize; tip?: TipSide }) {
  return (
    <button type={type} aria-label={label} className={`${iconButtonCls(variant, size)} ${className}`} {...rest}>
      <Icon size={ICON_PX[size]} aria-hidden />
      <span className="tip" data-side={tip} aria-hidden>{label}</span>
    </button>
  );
}

/** Link só com o ícone, com nome acessível e dica. */
export function IconLink({ href, label, icon: Icon, variant = "ghost", size = "md", tip = "top", className = "", ...rest }: Omit<ComponentProps<typeof Link>, "className" | "children"> & { href: string; label: string; icon: LucideIcon; variant?: ButtonVariant; size?: ButtonSize; tip?: TipSide; className?: string }) {
  return (
    <Link href={href} aria-label={label} className={`${iconButtonCls(variant, size)} ${className}`} {...rest}>
      <Icon size={ICON_PX[size]} aria-hidden />
      <span className="tip" data-side={tip} aria-hidden>{label}</span>
    </Link>
  );
}

const STATUS_TONE: Record<StatusKind, Tone> = { done: "good", doing: "info", todo: "neutral", soon: "mid", late: "alert", warn: "mid", lock: "neutral", off: "neutral", info: "info" };

/** Situação: ícone, texto e cor juntos (nunca só a cor). */
export function StatusBadge({ kind, children, wrap = false, className = "" }: { kind: StatusKind; children: ReactNode; /** Deixa o texto quebrar (colunas estreitas). */ wrap?: boolean; className?: string }) {
  const Icon = STATUS_ICONS[kind];
  return (
    <span className={`status-pill inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ${wrap ? "" : "whitespace-nowrap"} ${BADGE_TONES[STATUS_TONE[kind]]} ${className}`}>
      <Icon size={14} aria-hidden className="shrink-0" />{children}
    </span>
  );
}

/** Avatar com as iniciais, para listas de estudantes e de pessoas. Decorativo: o nome vem ao lado. */
const AVATAR_SIZES = { sm: "size-8 text-xs", md: "size-10 text-sm", lg: "size-12 text-base" } as const;

export function Avatar({ name, hue, size = "md", className = "" }: { name: string; hue?: number; size?: keyof typeof AVATAR_SIZES; className?: string }) {
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center rounded-full font-medium text-ink ${AVATAR_SIZES[size]} ${className}`} style={{ backgroundColor: `oklch(90% 0.06 ${hue ?? hueOf(name)})` }}>
      {initialsOf(name)}
    </span>
  );
}

/** Grupo de botões que trocam a vista (Lista | Cartões, 7 dias | 30 dias | Ano). */
/**
 * Filtro segmentado. `even`: opções de largura igual numa grade (as colunas vêm em `className`), para
 * quebrar em linhas cheias (2 × 2), nunca com uma opção sozinha embaixo.
 */
export function Segmented({ label, items, className = "", even = false }: { label: string; items: { href: string; label: ReactNode; icon?: LucideIcon; current: boolean; key?: string }[]; className?: string; even?: boolean }) {
  return (
    <nav aria-label={label} className={`${even ? "grid" : "inline-flex max-w-full flex-wrap"} gap-1 rounded-control bg-surface-muted p-1 ${className}`}>
      {items.map(({ href, label: text, icon: Icon, current, key }) => (
        <Link key={key ?? href} href={href} scroll={false} aria-current={current ? "page" : undefined} className={`inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-lg ${even ? "px-2" : "px-3"} text-sm text-ink-soft transition-colors hover:text-ink aria-[current=page]:bg-paper-raised aria-[current=page]:font-medium aria-[current=page]:text-ink aria-[current=page]:shadow-e1`}>
          {Icon ? <Icon size={16} aria-hidden /> : null}{text}
        </Link>
      ))}
    </nav>
  );
}
