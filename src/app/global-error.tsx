"use client";

import "./globals.css";
import { ErrorScreen } from "@/components/error-screen";

// Falha no próprio layout da raiz (marca do município, banco fora do ar): esta tela
// substitui o layout inteiro, então traz o <html>, o <body> e os estilos.
export default function GlobalError({ error, unstable_retry }: { error: Error & { digest?: string }; unstable_retry: () => void }) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full">
        <title>IncluiEdu — Não foi possível abrir</title>
        <main className="app-frame items-center justify-center px-4 py-10 sm:px-10 sm:py-16">
          <ErrorScreen error={error} retry={unstable_retry} />
        </main>
      </body>
    </html>
  );
}
