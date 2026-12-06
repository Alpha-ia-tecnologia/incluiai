import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { tutorialsFor } from "@/lib/tutorials";
import { PageHeader } from "@/components/ui";
import { TutorialCard } from "@/components/tutorial-card";
import { BackLink } from "@/components/back-link";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Vídeos" };

export default async function TutorialsPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const tutorials = await tutorialsFor(user.role);
  if (!tutorials.length) redirect("/ajuda");
  return (
    <div className="mx-auto max-w-5xl">
      <BackLink href="/ajuda">Ajuda</BackLink>
      <PageHeader title="Vídeos" />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tutorials.map((tutorial) => <li key={tutorial.id} className="min-w-0"><TutorialCard tutorial={tutorial} /></li>)}
      </ul>
    </div>
  );
}
