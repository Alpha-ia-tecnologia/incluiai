"use client";

import { useEffect, useId, useState } from "react";
import { Square, Volume2 } from "lucide-react";
import { SPEECH_RATES } from "@/lib/speech-text";
import { BUTTON_CLS } from "@/components/form-styles";
import { MenuDetails } from "@/components/menu-details";
import { useSpeech } from "@/components/speech";
import { TextSizeControl } from "@/components/text-size-control";

function readableText(root: HTMLElement): string {
  const parts: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push(node.textContent ?? "");
      return;
    }
    if (!(node instanceof Element)) return;
    if (node.matches("button, select, input, textarea, svg, script, style, summary, [aria-hidden='true'], [data-read-skip], .sr-only")) return;
    if (!node.checkVisibility()) return;
    const block = !getComputedStyle(node).display.startsWith("inline");
    if (block) parts.push("\n");
    node.childNodes.forEach(walk);
    if (block) parts.push("\n");
  };
  walk(root);
  return parts.join("");
}

type Status = "parado" | "lendo" | "confirmar" | "sem-voz";

export function ReadAloud({ targetId, label = "Ouvir" }: { targetId: string; label?: string }) {
  const { available, voice, remote, speak, cancel } = useSpeech();
  const [status, setStatus] = useState<Status>("parado");
  const [rate, setRate] = useState<number>(1);
  const [remoteOk, setRemoteOk] = useState(false);
  const id = useId();
  // No celular, só o verbo fica à vista ("Ouvir"), para caber numa linha; o nome acessível continua inteiro.
  const [verb, ...words] = label.split(" ");
  const rest = words.join(" ");

  useEffect(() => cancel, [cancel]);

  const start = (confirmed = remoteOk) => {
    if (!voice) return setStatus("sem-voz");
    if (remote && !confirmed) return setStatus("confirmar");
    const root = document.getElementById(targetId);
    if (root && speak(readableText(root), { rate, onEnd: () => setStatus("parado") })) setStatus("lendo");
  };
  const stop = () => {
    cancel();
    setStatus("parado");
  };

  return (
    <div className="grid gap-2 print:hidden" data-read-skip>
      <div className="flex flex-wrap items-center gap-2">
        {!available ? null : status === "lendo" ? (
          <button type="button" onClick={stop} className={BUTTON_CLS.quiet}><Square size={16} aria-hidden /> Parar a leitura</button>
        ) : (
          <button type="button" onClick={() => start()} className={BUTTON_CLS.quiet}><Volume2 size={16} aria-hidden /> <span>{verb}{rest ? <span className="max-sm:sr-only"> {rest}</span> : null}</span></button>
        )}
        <MenuDetails className="relative">
          <summary className={`${BUTTON_CLS.quiet} list-none px-3.5 [&::-webkit-details-marker]:hidden`}><span aria-hidden className="text-base leading-none">Aa</span><span className="sr-only">{available ? "Tamanho do texto e velocidade da leitura" : "Tamanho do texto"}</span></summary>
          <div className={`menu-panel grid w-60 gap-4 p-4 text-ink ${available ? "!left-1/2 !right-auto -translate-x-1/2" : "!left-0 !right-auto"}`}>
            <div>
              <p className="mb-2 text-sm font-medium">Tamanho do texto</p>
              <TextSizeControl plain />
            </div>
            {available ? (
              <div role="group" aria-labelledby={`${id}-velocidade`}>
                <p id={`${id}-velocidade`} className="mb-2 text-sm font-medium">Velocidade da leitura</p>
                <div className="grid grid-cols-3 gap-1">
                  {SPEECH_RATES.map((option) => (
                    <button key={option.value} type="button" aria-pressed={rate === option.value} onClick={() => setRate(option.value)} className={`min-h-11 rounded-xl text-sm transition-colors ${rate === option.value ? "bg-action font-medium text-on-action" : "bg-surface-muted text-ink hover:bg-line"}`}>{option.label}</button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </MenuDetails>
      </div>
      {status === "confirmar" ? (
        <div role="alert" className="max-w-md rounded-xl bg-amber-soft px-4 py-3 text-sm leading-relaxed text-amber">
          <p>Este navegador só tem voz pela internet: ele envia o texto ao serviço de voz dele (no Chrome, o Google), e o texto pode ter o nome do estudante.</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => { setRemoteOk(true); start(true); }} className={BUTTON_CLS.quiet}>Ouvir mesmo assim</button>
            <button type="button" onClick={() => setStatus("parado")} className={BUTTON_CLS.quiet}>Cancelar</button>
          </div>
        </div>
      ) : null}
      {status === "sem-voz" ? <p role="alert" className="text-sm text-surface-ink-soft">Este navegador não tem voz em português. Experimente outro navegador ou o leitor de tela do aparelho.</p> : null}
      <p role="status" className="sr-only">{status === "lendo" ? "Lendo em voz alta." : ""}</p>
    </div>
  );
}
