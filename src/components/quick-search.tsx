"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Search, type LucideIcon } from "lucide-react";
import type { QuickSearchStudent } from "@/app/api/busca/route";
import type { NavigationItem } from "@/lib/navigation";
import { NAV_ICONS } from "./nav-icons";
import { ACTION_ICONS, AREA_ICONS, PART_ICONS } from "./icons";

const ICONS = { ...ACTION_ICONS, ...PART_ICONS, ...AREA_ICONS };
export type QuickIcon = keyof typeof ICONS;
export type QuickAction = { label: string; href: string; icon: QuickIcon };

type Item = { id: string; group: string; label: string; detail?: string; href: string; icon: LucideIcon };

const noop = () => () => {};
const onMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const normalized = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("pt-BR").trim();
const matches = (text: string, query: string) => !query || normalized(text).includes(query);

// Busca rápida (Ctrl+K): estudante pelo nome, ações e páginas, sem trocar de tela.
// Respeita o perfil: a lista de estudantes só vem para quem vê nomes, e as ações
// chegam prontas do servidor conforme as permissões.
export function QuickSearch({ links, actions, students: withStudents, nominalSearch }: {
  links: Pick<NavigationItem, "href" | "label" | "icon">[];
  actions: QuickAction[];
  students: boolean;
  /** Perfis sem nomes na rotina (Secretaria): a busca leva à lista, onde se informa o motivo. */
  nominalSearch: boolean;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<{ query: string; students: QuickSearchStudent[] }>({ query: "", students: [] });
  const [active, setActive] = useState(0);
  const isMac = useSyncExternalStore(noop, onMac, () => false);
  const q = normalized(query);

  const open = useCallback(() => {
    const modal = dialog.current;
    if (!modal || modal.open) return;
    setQuery("");
    setActive(0);
    modal.showModal();
    input.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (!withStudents || q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetch(`/api/busca?q=${encodeURIComponent(q)}`, { signal: controller.signal })
        .then((response) => (response.ok ? response.json() : { students: [] }))
        .then((data: { students: QuickSearchStudent[] }) => setFound({ query: q, students: data.students }))
        .catch(() => {});
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, withStudents]);

  const items = useMemo(() => {
    const students = withStudents && q.length >= 2 && found.query === q ? found.students : [];
    const list: Item[] = students.map((student) => ({ id: `e-${student.id}`, group: "Estudantes", label: student.name, detail: student.detail, href: student.href, icon: AREA_ICONS.estudantes }));
    const first = students[0];
    if (first) {
      if (first.lessonHref) list.push({ id: "a-aula", group: "Ações", label: `Registrar aula de ${first.name}`, href: first.lessonHref, icon: PART_ICONS.registro });
      list.push({ id: "a-plano", group: "Ações", label: `Abrir o plano de ${first.name}`, href: first.planHref, icon: PART_ICONS.plano });
      if (first.dossierHref) list.push({ id: "a-dossie", group: "Ações", label: `Imprimir o dossiê de ${first.name}`, href: first.dossierHref, icon: ACTION_ICONS.imprimir });
    }
    if (nominalSearch && q.length >= 3) list.push({ id: "a-nominal", group: "Ações", label: `Buscar “${query.trim()}” na lista de estudantes`, href: `/estudantes?q=${encodeURIComponent(query.trim())}`, icon: ACTION_ICONS.buscar });
    for (const action of actions) if (matches(action.label, q)) list.push({ id: `a-${action.href}`, group: "Ações", label: action.label, href: action.href, icon: ICONS[action.icon] });
    for (const link of links) if (matches(link.label, q)) list.push({ id: `p-${link.href}`, group: "Páginas", label: link.label, href: link.href, icon: NAV_ICONS[link.icon] });
    return list;
  }, [actions, found, links, nominalSearch, q, query, withStudents]);

  const current = Math.min(active, Math.max(items.length - 1, 0));
  const go = (item: Item | undefined) => {
    if (!item) return;
    dialog.current?.close();
    router.push(item.href);
  };
  useEffect(() => {
    document.getElementById(`${listId}-${current}`)?.scrollIntoView({ block: "nearest" });
  }, [current, listId]);

  const placeholder = withStudents ? "Buscar estudante, ação ou página" : nominalSearch ? "Buscar página, ação ou estudante" : "Buscar página ou ação";
  const shortcut = isMac ? "⌘ K" : "Ctrl K";

  return (
    <>
      <button type="button" onClick={open} aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" className="quick-search-trigger print:hidden">
        <Search size={16} aria-hidden className="shrink-0" />
        <span className="quick-search-text">Buscar<span className="quick-search-more">{withStudents ? " estudante ou ação" : " página ou ação"}</span></span>
        <span className="sr-only quick-search-sr">Buscar</span>
        <kbd className="quick-search-kbd" aria-hidden>{shortcut}</kbd>
      </button>
      <dialog
        ref={dialog}
        aria-label="Busca rápida"
        className="palette"
        onClick={(event) => { if (event.target === dialog.current) dialog.current?.close(); }}
      >
        <div className="palette-head flex items-center gap-3 px-4">
          <Search size={18} className="shrink-0 text-ink-soft" aria-hidden />
          <input
            ref={input}
            role="combobox"
            aria-expanded={items.length > 0}
            aria-controls={listId}
            aria-activedescendant={items.length ? `${listId}-${current}` : undefined}
            aria-autocomplete="list"
            aria-label={placeholder}
            value={query}
            placeholder={placeholder}
            onChange={(event) => { setQuery(event.target.value); setActive(0); }}
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") { event.preventDefault(); setActive((value) => Math.min(value + 1, items.length - 1)); }
              else if (event.key === "ArrowUp") { event.preventDefault(); setActive((value) => Math.max(value - 1, 0)); }
              else if (event.key === "Enter") { event.preventDefault(); go(items[current]); }
            }}
            className="palette-input min-h-14 min-w-0 flex-1 bg-transparent text-base text-ink outline-none"
          />
          <button type="button" onClick={() => dialog.current?.close()} className="palette-kbd">Esc<span className="sr-only">: fechar a busca</span></button>
        </div>
        <ul id={listId} role="listbox" aria-label="Resultados" className="palette-list">
          {items.map((item, index) => {
            const Icon = item.icon;
            const header = index === 0 || items[index - 1].group !== item.group;
            return (
              <li key={item.id} role="presentation">
                {header ? <p className="palette-group" role="presentation">{item.group}</p> : null}
                <div
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === current}
                  onPointerMove={() => setActive(index)}
                  onClick={() => go(item)}
                  className="palette-option"
                >
                  <Icon size={16} aria-hidden className="shrink-0 text-ink-soft" />
                  <span className="min-w-0 flex-1 truncate">{item.label}</span>
                  {item.detail ? <span className="shrink-0 text-xs text-ink-soft">{item.detail}</span> : null}
                </div>
              </li>
            );
          })}
          {!items.length ? <li role="presentation" className="px-4 py-8 text-center text-sm text-ink-soft">{q.length < 2 && withStudents ? "Digite parte do nome do estudante." : "Nada encontrado com esse texto."}</li> : null}
        </ul>
        <p className="palette-foot" aria-hidden>
          <kbd>↑</kbd><kbd>↓</kbd> navegar <kbd>Enter</kbd> abrir <kbd>Esc</kbd> fechar
        </p>
      </dialog>
    </>
  );
}
