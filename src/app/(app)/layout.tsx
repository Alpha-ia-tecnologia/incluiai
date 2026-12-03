import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth";
import { Shell } from "@/components/shell";
import { RAIL_COOKIE } from "@/components/rail-cookie";
import { unreadNotices } from "@/lib/notifications";
import { currentBrand } from "@/lib/tenant";

export default async function AppLayout({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const railCollapsed = (await cookies()).get(RAIL_COOKIE)?.value === "recolhido";
  return <Shell user={user} notices={await unreadNotices(user.id)} brand={await currentBrand()} railCollapsed={railCollapsed}>{children}</Shell>;
}
