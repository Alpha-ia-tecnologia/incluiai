"use client";

import { FileDown, Printer } from "lucide-react";
import { BUTTON_CLS } from "@/components/form-styles";

/** Imprimir a página; com `pdf`, o mesmo diálogo, onde se escolhe "Salvar como PDF". */
export function PrintButton({ label = "Imprimir", className = BUTTON_CLS.quiet, pdf = false }: { label?: string; className?: string; pdf?: boolean }) {
  const Icon = pdf ? FileDown : Printer;
  return (
    <button
      type="button"
      onClick={() => window.print()}
      title={pdf ? "Na janela de impressão, escolha “Salvar como PDF”." : undefined}
      className={className}
    >
      <Icon size={16} aria-hidden /> {label}
    </button>
  );
}
