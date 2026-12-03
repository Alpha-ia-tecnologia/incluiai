"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { activeItem, type NavigationItem } from "@/lib/navigation";
import { STUDENT_TABS } from "@/lib/student-tab-list";
import { CONTENT_ID } from "@/lib/landmarks";

type Crumb = { label: string; href?: string };

const STUDENT_ROOT = /^\/estudantes\/(?!novo$|importar$)([^/]+)(?:\/(.*))?$/;

// Caminho da página na barra de cima: Estudantes › Nome › Parte atual.
// O nome do estudante e o título das páginas internas vêm da própria página
// (o h1), lidos depois que ela aparece.
export function Breadcrumbs({ links }: { links: Pick<NavigationItem, "href" | "label" | "railLabel" | "exact">[] }) {
  const pathname = usePathname();
  const [titles, setTitles] = useState<{ path: string; page: string; student: string }>({ path: "", page: "", student: "" });

  useEffect(() => {
    const main = document.getElementById(CONTENT_ID);
    if (!main) return;
    const read = () => {
      const student = document.querySelector(".student-head-name")?.textContent?.trim() ?? "";
      const heading = [...main.querySelectorAll("h1")].find((h1) => !h1.classList.contains("student-head-name"));
      const page = heading?.textContent?.trim() ?? "";
      setTitles((current) => (current.path === pathname && current.page === page && current.student === student ? current : { path: pathname, page, student }));
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(main, { childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [pathname]);

  const fresh = titles.path === pathname;
  const page = fresh ? titles.page : "";
  const student = fresh ? titles.student : "";
  const crumbs: Crumb[] = [];
  const section = activeItem(links as NavigationItem[], pathname);
  if (section) crumbs.push({ label: section.railLabel ?? section.label, href: section.href });
  const inStudent = section?.href === "/estudantes" ? STUDENT_ROOT.exec(pathname) : null;
  if (inStudent) {
    const [, id, rest = ""] = inStudent;
    const base = `/estudantes/${id}`;
    crumbs.push({ label: student || "Estudante", href: base });
    const tab = rest ? [...STUDENT_TABS].filter((item) => item.slug && (rest === item.slug || rest.startsWith(`${item.slug}/`))).sort((a, b) => b.slug.length - a.slug.length)[0] : STUDENT_TABS[0];
    if (tab) crumbs.push({ label: tab.label, href: tab.slug ? `${base}/${tab.slug}` : base });
  } else if (!section || pathname !== section.href) {
    const cleaned = page.replace(/[.:]$/, "");
    if (cleaned) crumbs.push({ label: cleaned });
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
