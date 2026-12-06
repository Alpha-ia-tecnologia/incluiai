import type { Metadata } from "next";
import Link from "next/link";
import { Bell } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { emailConfigured } from "@/lib/email";
import { formatDate } from "@/lib/dates";
import { readNotices } from "@/lib/notifications";
import { setNoticePrefs } from "@/actions/notifications";
import { Badge, Card, EmptyState, PageHeader, SectionTitle } from "@/components/ui";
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
                <Link href={notice.href} className="flex min-h-11 flex-wrap items-center justify-between gap-2 rounded-2xl border border-line bg-paper-raised px-4 py-3 text-sm hover:border-brand">
                  <span className="flex min-w-0 items-center gap-2 text-ink"><Bell size={16} aria-hidden className="shrink-0 text-brand-strong" /> {notice.title}</span>
                  <span className="flex items-center gap-2 text-sm text-ink-soft">{unread.has(notice.id) ? <Badge tone="info">Novo</Badge> : null}{formatDate(notice.createdAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState title="Nenhum aviso ainda" hint="As novidades do acompanhamento aparecem aqui." />
        )}
        <Card>
          <SectionTitle>Como receber os avisos</SectionTitle>
          <NoticePrefsForm action={setNoticePrefs} notifyByEmail={prefs.notifyByEmail} weeklyCheckIn={prefs.weeklyCheckIn} emailOn={emailConfigured()} family={can(user.role, "familyPortal")} />
        </Card>
      </div>
    </>
  );
}
