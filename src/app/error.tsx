"use client";

import { ErrorScreen } from "@/components/error-screen";

// Fora da área logada (entrada, jogos, administração da plataforma): a mesma tela, no centro, como a de endereço inexistente.
export default function RootError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <main className="app-frame items-center justify-center px-4 py-10 sm:px-10 sm:py-16">
      <ErrorScreen error={error} retry={unstable_retry} />
    </main>
  );
}
