"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { activeItem, type NavigationItem } from "@/lib/navigation";
import { STUDENT_TABS } from "@/lib/student-tab-list";
import { CONTENT_ID } from "@/lib/landmarks";

type Crumb = { label: string; href?: string };

// Fora da ficha: as páginas de Estudantes que não são de um estudante.
const STUDENT_ROOT = /^\/estudantes\/(?!novo$|importar$|registrar-turma$|completar$|fechamento(?:\/|$))([^/]+)(?:\/(.*))?$/;

// Caminho da página na barra de cima: Estudantes › Nome › Parte atual.
// O nome do estudante e o título das páginas internas vêm da própria página
// (o h1), lidos depois que ela aparece.
export function Breadcrumbs({ links }: { links: Pick<NavigationItem, "href" | "label" | "railLabel" | "exact">[] }) {
  const pathname = usePathname();
  const [titles, setTitles] = useState<{ path: string; page: string; student: string; back: Crumb | null }>({ path: "", page: "", student: "", back: null });

  useEffect(() => {
    const main = document.getElementById(CONTENT_ID);
    if (!main) return;
    const read = () => {
      const student = document.querySelector(".student-head-name")?.textContent?.trim() ?? "";
      // O Voltar da página (BackLink) é o passo anterior; o título é o primeiro h1/h2 depois dele.
      const link = [...main.querySelectorAll<HTMLAnchorElement>("a[data-voltar]")].at(-1);
      const back = link ? { label: link.textContent?.trim() ?? "", href: link.getAttribute("href") ?? "" } : null;
      const heading = link
        ? [...main.querySelectorAll<HTMLElement>("h1, h2")].find((item) => link.compareDocumentPosition(item) & Node.DOCUMENT_POSITION_FOLLOWING)
        : [...main.querySelectorAll<HTMLElement>("h1")].find((h1) => !h1.classList.contains("student-head-name"));
      const page = (heading?.dataset.crumb ?? heading?.textContent ?? "").trim();
      setTitles((current) => (current.path === pathname && current.page === page && current.student === student && current.back?.href === back?.href && current.back?.label === back?.label
        ? current
        : { path: pathname, page, student, back }));
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(main, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [pathname]);

  const fresh = titles.path === pathname;
  // Nas páginas de impressão o título é o do documento; no caminho, a página é a impressão dele.
  const page = !fresh ? "" : pathname.endsWith("/imprimir") ? "Impressão" : titles.page.replace(/[.:?]$/, "");
  const student = fresh ? titles.student : "";
  const back = fresh ? titles.back : null;
  const crumbs: Crumb[] = [];
  const section = activeItem(links as NavigationItem[], pathname);
  if (section) crumbs.push({ label: section.railLabel ?? section.label, href: section.href });
  const inStudent = section?.href === "/estudantes" ? STUDENT_ROOT.exec(pathname) : null;
  // Página abaixo do último passo conhecido: a seção, ou a aba da ficha do estudante.
  let deeper = Boolean(back) || !section || pathname !== section.href;
  if (inStudent) {
    const [, id, rest = ""] = inStudent;
    const base = `/estudantes/${id}`;
    crumbs.push({ label: student || "Estudante", href: base });
    const tab = rest ? [...STUDENT_TABS].filter((item) => item.slug && (rest === item.slug || rest.startsWith(`${item.slug}/`))).sort((a, b) => b.slug.length - a.slug.length)[0] : STUDENT_TABS[0];
    if (tab) crumbs.push({ label: tab.label, href: tab.slug ? `${base}/${tab.slug}` : base });
    deeper = rest !== (tab?.slug ?? "");
  }
  if (deeper) {
    // O Voltar é o passo anterior: se o lugar já está no caminho (mesmo endereço, talvez com
    // âncora), o passo passa a levar aonde o Voltar leva; senão, entra antes da página.
    if (back?.href) {
      const path = back.href.split(/[?#]/)[0];
      const known = crumbs.findLast((crumb) => crumb.href?.split(/[?#]/)[0] === path);
      if (known) {
        known.href = back.href;
        crumbs.splice(crumbs.indexOf(known) + 1);
      } else crumbs.push(back);
    }
    if (page) crumbs.push({ label: page });
  }
  if (!crumbs.length) return <div className="min-w-0 flex-1" />;

  return (
    <nav aria-label="Caminho" className="crumbs min-w-0 flex-1">
      <ol className="flex min-w-0 items-center gap-1 text-sm">
        {crumbs.map((crumb, index) => {
          const last = index === crumbs.length - 1;
          return (
            <li key={`${index}-${crumb.label}`} className={`flex min-w-0 items-center gap-1 ${last ? "shrink" : "shrink-[2]"}`}>
              {index > 0 ? <ChevronRight size={14} className="shrink-0 text-ink-soft" aria-hidden /> : null}
              {last || !crumb.href
                ? <span aria-current={last ? "page" : undefined} className={`truncate ${last ? "font-medium text-ink" : "text-ink-soft"}`}>{crumb.label}</span>
                : <Link href={crumb.href} className="truncate rounded-md px-0.5 text-ink-soft underline-offset-4 hover:text-ink hover:underline">{crumb.label}</Link>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
