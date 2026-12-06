import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { redirectToLogin } from "@/lib/login-redirect";

// Configurações: abre na seção que mais importa para o perfil.
export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  redirect(can(user.role, "configureAi") ? "/configuracao-ia" : "/conta/seguranca");
}
