"use client";

import Link from "next/link";
import { useEffect } from "react";
import { ArrowLeft, RotateCcw } from "lucide-react";
import { PageHero } from "@/components/ui";
import { BUTTON_CLS } from "@/components/form-styles";

// A tela de falha inesperada, a mesma dentro e fora da área logada: diz que o que
// estava salvo continua salvo, oferece tentar de novo e mostra o código para a equipe técnica.
export function ErrorScreen({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <PageHero
      standalone
      character="care"
      title="Não foi possível abrir esta tela agora"
      lede={<p>Pode ter sido uma falha passageira de conexão. O que já estava salvo continua salvo.{error.digest ? ` Se o problema continuar, informe à equipe técnica o código ${error.digest}.` : ""}</p>}
      actions={<>
        <button type="button" onClick={() => retry()} className={BUTTON_CLS.primary}><RotateCcw size={16} aria-hidden /> Tentar de novo</button>
        <Link href="/" className={BUTTON_CLS.quiet}><ArrowLeft size={16} aria-hidden /> Voltar para o início</Link>
      </>}
    />
  );
}
