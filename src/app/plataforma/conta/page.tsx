import type { Metadata } from "next";
import { requirePlatformUser } from "@/lib/auth";
import { AccountSecurity } from "@/components/account-security";
import { PageHeader } from "@/components/ui";
import { readRecoveryCodeUsed, type SearchParams } from "@/lib/search-params";

export const metadata: Metadata = { title: "Minha conta" };

export default async function PlatformAccountPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, query] = await Promise.all([requirePlatformUser(), searchParams]);
  return (
    <>
      <PageHeader title="Minha conta" lede={`Senha, verificação em duas etapas e sessões de ${user.email}.`} />
      <AccountSecurity session={user} usedRecovery={readRecoveryCodeUsed(query)} />
    </>
  );
}
