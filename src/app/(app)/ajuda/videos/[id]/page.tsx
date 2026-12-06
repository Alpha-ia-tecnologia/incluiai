import { notFound } from "next/navigation";
import { Clock } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import type { Metadata } from "next";
import { listTutorials, tutorialsFor } from "@/lib/tutorials";
import { formatDuration } from "@/lib/tutorials-core";
import { Badge, PageHeader } from "@/components/ui";
import { TutorialCard } from "@/components/tutorial-card";
import { BackLink } from "@/components/back-link";
import { redirectToLogin } from "@/lib/login-redirect";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  return { title: (await listTutorials()).find((tutorial) => tutorial.id === id)?.title ?? "Vídeo" };
}

export default async function TutorialPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  const { id } = await params;
  const tutorials = await tutorialsFor(user.role);
  const index = tutorials.findIndex((tutorial) => tutorial.id === id);
  if (index < 0) notFound();
  const tutorial = tutorials[index];
  const next = [...tutorials.slice(index + 1), ...tutorials.slice(0, index)].slice(0, 3);
  return (
    <div className="mx-auto max-w-4xl">
      <BackLink href={tutorials.length > 1 ? "/ajuda/videos" : "/ajuda"}>{tutorials.length > 1 ? "Vídeos" : "Ajuda"}</BackLink>
      <PageHeader title={tutorial.title} lede={tutorial.summary} />
      <p className="-mt-2 mb-5 flex flex-wrap gap-2">
        <Badge tone="info"><Clock size={12} aria-hidden /> {formatDuration(tutorial.seconds)}</Badge>
        <Badge>{tutorial.audience}</Badge>
      </p>
      <video controls preload="metadata" playsInline poster={tutorial.poster ? `/tutoriais/${tutorial.poster}` : undefined} className="aspect-video w-full rounded-2xl border border-line bg-ink-strong" aria-label={`Vídeo: ${tutorial.title}`}>
        <source src={`/tutoriais/${tutorial.video}`} type="video/mp4" />
      </video>
      {next.length ? (
        <section aria-labelledby="proximos-videos" className="mt-10">
          <h2 id="proximos-videos" className="mb-4 text-xl font-medium">Próximos vídeos</h2>
          <ul className="grid gap-4 sm:grid-cols-3">
            {next.map((item) => <li key={item.id} className="min-w-0"><TutorialCard tutorial={item} /></li>)}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
