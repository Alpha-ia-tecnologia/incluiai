"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { iconButtonCls } from "./form-styles";

// O layout não renderiza de novo a cada navegação.
export function NoticeBell({ unread, latest }: { unread: number; latest: string | null }) {
  const pathname = usePathname();
  const [seen, setSeen] = useState<string | null>(null);
  if (pathname === "/avisos" && latest && seen !== latest) setSeen(latest);
  const count = latest && seen === latest ? 0 : unread;
  return (
    <Link href="/avisos" aria-label={count ? `Avisos: ${count} ${count === 1 ? "novo" : "novos"}` : "Avisos"} className={`${iconButtonCls("ghost")} text-ink-soft`}>
      <Bell size={20} aria-hidden />
      <span className="tip" data-side="bottom" aria-hidden>Avisos</span>
      {count ? <span aria-hidden className="absolute right-1 top-1 flex min-w-5 items-center justify-center rounded-full bg-coral px-1 text-xs font-medium tabular-nums text-white">{count > 9 ? "9+" : count}</span> : null}
    </Link>
  );
}
