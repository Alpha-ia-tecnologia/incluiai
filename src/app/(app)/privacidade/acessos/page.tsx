import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { redirectToLogin } from "@/lib/login-redirect";
import { ACCESS_PERIODS, accessPeriod, accessSince } from "@/lib/privacy-core";
import { canSeePrivacyCenter, justifiedAccesses } from "@/lib/privacy";
import { plural } from "@/lib/format";
import { param, type SearchParams } from "@/lib/search-params";
import { BackLink } from "@/components/back-link";
import { BUTTON_CLS } from "@/components/form-styles";
import { ACTION_ICONS } from "@/components/icons";
import { JustifiedAccessList } from "@/components/justified-access";
import { PrintButton } from "@/components/print-button";
import { EmptyState, PageHeader, Segmented } from "@/components/ui";

export const metadata: Metadata = { title: "Acessos justificados" };

export default async function JustifiedAccessPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!canSeePrivacyCenter(user)) redirect("/");
  const period = accessPeriod(param((await searchParams).periodo));
  const rows = await justifiedAccesses(user, accessSince(period, new Date()));
  const Sheet = ACTION_ICONS.exportarPlanilha;
  return (
    <>
      <div className="print:hidden"><BackLink href="/privacidade">Central de privacidade</BackLink></div>
      <PageHeader
        title="Acessos justificados"
        lede={rows.length ? `${plural(rows.length, "vez", "vezes")} em que alguém de fora da escola abriu a ficha de um estudante, com o motivo.` : undefined}
        actions={rows.length ? (
          <span className="flex flex-wrap gap-2 print:hidden">
            <PrintButton label="Imprimir" />
            <a href={`/privacidade/acessos/planilha?periodo=${period}`} download className={BUTTON_CLS.quiet}><Sheet size={16} aria-hidden /> Planilha</a>
          </span>
        ) : undefined}
      />
      <Segmented label="Período" className="mb-5 print:hidden" items={ACCESS_PERIODS.map((item) => ({ key: item.key, href: `/privacidade/acessos?periodo=${item.key}`, label: item.label, current: item.key === period }))} />
      {rows.length
        ? <div className="rounded-2xl border border-line bg-paper-raised px-4 sm:px-5"><JustifiedAccessList rows={rows} linked={Boolean(user.schoolId)} /></div>
        : <EmptyState title="Nenhum acesso justificado no período" hint="Quando a Secretaria abre a ficha de um estudante, o motivo aparece aqui e no portal da família." />}
    </>
  );
}
