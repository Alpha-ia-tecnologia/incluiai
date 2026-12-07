import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/auth";
import { AccountSecurity } from "@/components/account-security";
import { SettingsFrame } from "@/components/settings-frame";
import { readRecoveryCodeUsed, type SearchParams } from "@/lib/search-params";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Segurança da conta" };

export default async function AccountSecurityPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [session, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!session) return redirectToLogin();
  return (
    <SettingsFrame role={session.role} current="seguranca">
      <AccountSecurity session={session} usedRecovery={readRecoveryCodeUsed(query)} />
    </SettingsFrame>
  );
}
