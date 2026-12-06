import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { getCurrentUser, sessionClock } from "@/lib/auth";
import { Shell } from "@/components/shell";
import { SessionWatch } from "@/components/session-watch";
import { RAIL_COOKIE } from "@/components/rail-cookie";
import { unreadNotices } from "@/lib/notifications";
import { currentBrand } from "@/lib/tenant";
import { redirectToLogin } from "@/lib/login-redirect";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const railCollapsed = (await cookies()).get(RAIL_COOKIE)?.value === "recolhido";
  const clock = await sessionClock();
  return (
    <>
      {/* Antes da moldura: com o aviso à vista, o primeiro Tab chega ao "Continuar conectado". */}
      {clock ? <SessionWatch initial={clock} /> : null}
      <Shell user={user} notices={await unreadNotices(user.id)} brand={await currentBrand()} railCollapsed={railCollapsed}>{children}</Shell>
    </>
  );
}
