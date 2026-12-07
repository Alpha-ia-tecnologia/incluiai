"use client";

import { useEffect, useState } from "react";
import { Smartphone } from "lucide-react";
import { BUTTON_CLS } from "@/components/form-styles";

// O Chrome e o Edge avisam quando dá para pôr o ícone na tela inicial; o evento não está na lib do TypeScript.
type InstallPrompt = Event & { prompt: () => Promise<unknown> };

/** O botão só aparece onde o navegador sabe pôr o ícone sozinho; nos outros, valem as instruções ao lado. */
export function InstallButton() {
  const [offer, setOffer] = useState<InstallPrompt | null>(null);
  useEffect(() => {
    const keep = (event: Event) => setOffer(event as InstallPrompt);
    const clear = () => setOffer(null);
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", clear);
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", clear);
    };
  }, []);
  if (!offer) return null;
  const install = () => {
    setOffer(null);
    void offer.prompt();
  };
  return <button type="button" onClick={install} className={BUTTON_CLS.secondary}><Smartphone size={16} aria-hidden /> Pôr o ícone agora</button>;
}
