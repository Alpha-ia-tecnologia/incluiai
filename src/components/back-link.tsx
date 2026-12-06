import Link from "next/link";
import { ArrowLeft } from "lucide-react";

// O "← Voltar" de uma página interna. Aparece no celular e no tablet, onde o caminho do
// topo não cabe; no computador fica só o caminho completo. O caminho lê este link
// (data-voltar) e o usa como o passo anterior, então os dois levam sempre ao mesmo lugar.
// O rótulo é o nome do lugar ("Estudantes", "Sondagem"), não "Voltar para…": ele vira passo do caminho.
export function BackLink({ href, children, className = "mb-4" }: { href: string; children: string; className?: string }) {
  return (
    <Link href={href} data-voltar className={`inline-flex min-h-11 items-center gap-2 text-sm font-medium text-brand-strong hover:underline lg:hidden print:hidden ${className}`}>
      <ArrowLeft size={16} aria-hidden /> {children}
    </Link>
  );
}
