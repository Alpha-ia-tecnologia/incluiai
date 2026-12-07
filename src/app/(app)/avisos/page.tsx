import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { can, isLinkedRole } from "@/lib/roles";
import { emailConfigured } from "@/lib/email";
import { formatDate } from "@/lib/dates";
import { readNotices } from "@/lib/notifications";
import { setNoticePrefs } from "@/actions/notifications";
import { Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui";
import { NoticePrefsForm } from "@/components/notice-forms";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Avisos" };

export default async function NoticesPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const { notices, unread, prefs } = await readNotices(user);
  return (
    <>
      <PageHeader title="Avisos" />
      <div className="grid max-w-3xl gap-6">
        {notices.length ? (
          <ul className="grid gap-2">
            {notices.map((notice) => (
              <li key={notice.id}>
                <Link href={notice.href} data-novo={unread.has(notice.id) ? "" : undefined} className={`flex min-h-11 items-start gap-3 rounded-2xl border px-4 py-3 text-sm hover:border-brand ${unread.has(notice.id) ? "border-brand/40 bg-sky-soft" : "border-line bg-paper-raised"}`}>
                  <span aria-hidden className={`mt-1.5 size-2.5 shrink-0 rounded-full ${unread.has(notice.id) ? "bg-brand" : "border border-line"}`} />
                  <span className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                    <span className={`min-w-0 text-ink ${unread.has(notice.id) ? "font-medium" : ""}`}>{unread.has(notice.id) ? <span className="sr-only">Novo: </span> : null}{notice.title}</span>
                    <span className="text-sm text-ink-soft">{formatDate(notice.createdAt)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nenhum aviso ainda" hint="As novidades do acompanhamento aparecem aqui." />
        )}
        <Card>
          <SectionTitle>Como receber os avisos</SectionTitle>
          <NoticePrefsForm action={setNoticePrefs} prefs={prefs} emailOn={emailConfigured()} family={can(user.role, "familyPortal")} team={!isLinkedRole(user.role)} />
        </Card>
      </div>
    </>
  );
}
