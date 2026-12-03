"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { visibleTabs, type StudentTab, type StudentTabAccess } from "@/lib/student-tab-list";
import type { TabMark } from "@/lib/student-situation";
import { isActivePath } from "@/lib/navigation";
import { STATUS_ICONS, TAB_ICONS } from "./icons";

type Tab = StudentTab & { href: string };

const MARK_TONE: Record<TabMark["kind"], string> = { done: "text-green", doing: "text-action-ink", warn: "text-amber", late: "text-coral" };

// Ícone da seção e, nas abas da trilha, a marca de situação (feito, próximo
// passo, revisão vencida, registro atrasado). A marca entra como descrição da
// aba para o leitor de tela, fora do link: o nome da aba continua só o nome.
function SectionIcon({ slug, className = "" }: { slug: string; className?: string }) {
  const Icon = TAB_ICONS[slug.split("/")[0]];
  return Icon ? <Icon size={16} aria-hidden className={`shrink-0 ${className}`} /> : null;
}

function TabLabel({ tab, mark }: { tab: Tab; mark?: TabMark }) {
  const Mark = mark ? STATUS_ICONS[mark.kind] : null;
  return (
    <>
      <SectionIcon slug={tab.slug} className="record-tab-icon" />
      {tab.label}
      {Mark && mark ? <span aria-hidden title={mark.label} className={`record-tab-mark ${MARK_TONE[mark.kind]}`}><Mark size={14} /></span> : null}
    </>
  );
}

export function StudentTabs({ studentId, can, marks = {} }: { studentId: string; can: StudentTabAccess; marks?: Record<string, TabMark> }) {
  const pathname = usePathname();
  const markId = useId();
  const base = `/estudantes/${studentId}`;
  const tabs: Tab[] = visibleTabs(can).map((tab) => ({ ...tab, href: tab.slug ? `${base}/${tab.slug}` : base }));
  const active = tabs.find((tab) => isActivePath(pathname, tab.href, !tab.slug)) ?? tabs[0];
  const fixed = tabs.filter((tab) => tab.group !== "mais");
  const more = tabs.filter((tab) => tab.group === "mais");
  const cells = fixed.length + (more.length ? 1 : 0);
  const firstStep = fixed.find((tab) => tab.group === "trilha");
  const inMore = active.group === "mais";

  return (
    <nav aria-label="Seções do estudante" className="record-tabs print:hidden">
      <ul className="record-tabs-grid" style={{ "--tabs-all": cells, "--tabs-half": Math.ceil(cells / 2) } as CSSProperties}>
        {fixed.map((tab) => (
          <li key={tab.href} className="record-tabs-cell" data-edge={tab === firstStep ? "" : undefined}>
            <Link href={tab.href} aria-current={tab === active ? "page" : undefined} aria-describedby={marks[tab.slug] ? `${markId}-${tab.slug}` : undefined} className="record-tab">
              <TabLabel tab={tab} mark={marks[tab.slug]} />
            </Link>
            {marks[tab.slug] ? <span id={`${markId}-${tab.slug}`} hidden>{marks[tab.slug].label}</span> : null}
          </li>
        ))}
        {more.length ? (
          <li className="record-tabs-cell" data-edge="">
            <SectionMenu
              label="Mais seções do estudante"
              items={more}
              active={active}
              align="end"
              current={inMore}
              trigger={<>Mais{inMore ? <span className="sr-only">, atual: {active.label}</span> : null}</>}
            />
          </li>
        ) : null}
      </ul>
      <div className="record-tabs-switch">
        <SectionMenu
          label="Todas as seções do estudante"
          items={tabs}
          active={active}
          align="start"
          current
          trigger={<><span className="sr-only">Seção atual: </span>{active.label}</>}
        />
      </div>
    </nav>
  );
}

type MenuProps = { label: string; items: Tab[]; active: Tab; align: "start" | "end"; current: boolean; trigger: ReactNode };

function SectionMenu({ label, items, active, align, current, trigger }: MenuProps) {
  const pathname = usePathname();
  const menuId = useId();
  const ref = useRef<HTMLDivElement>(null);
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpenAt(null);
      ref.current?.querySelector("button")?.focus();
    };
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpenAt(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative h-full">
      <button type="button" aria-expanded={open} aria-controls={menuId} onClick={() => setOpenAt(open ? null : pathname)} className="record-tab" data-current={current ? "true" : undefined}>
        {trigger} <ChevronDown size={15} aria-hidden className={`shrink-0 ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <ul id={menuId} aria-label={label} className={`record-tabs-menu absolute top-full z-30 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-line bg-paper-raised p-2 shadow-e2 ${align === "end" ? "right-0" : "left-0"}`}>
          {items.map((tab, index) => (
            <li key={tab.href} className={index > 0 && items[index - 1].group !== tab.group ? "mt-1 border-t border-line pt-1" : undefined}>
              <Link href={tab.href} aria-current={tab === active ? "page" : undefined} className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-sm text-ink hover:bg-brand-soft aria-[current=page]:bg-brand-soft aria-[current=page]:font-medium aria-[current=page]:text-brand-strong [&>svg]:text-ink-soft">
                <SectionIcon slug={tab.slug} />
                {tab.label}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
