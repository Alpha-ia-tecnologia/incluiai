"use client";

import { useCallback, useContext, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { ActionFormStatus } from "@/components/action-form";
import { InlineWait, type InlineScene } from "@/components/garden-wait/garden-wait";
import { inlineCaption } from "@/lib/assistant/garden-scenes";
import { OWN_WAIT_ATTRIBUTE } from "@/components/loading-store";

// O App Router usa o React que vem com o Next (next/dist/compiled/react-dom), em que atualizações de estado
// dentro de um <form> pendente não reiniciam o useFormStatus.

// A limpeza do efeito de layout roda antes de o cartão deixar o documento.
function WaitCard({ keyboardFocus, children }: { keyboardFocus: RefObject<boolean>; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const card = ref.current;
    return () => {
      const active = document.activeElement;
      keyboardFocus.current = Boolean(card && active instanceof HTMLElement && card.contains(active) && active.matches(":focus-visible"));
    };
  }, [keyboardFocus]);
  return <div ref={ref} className="basis-full">{children}</div>;
}

// Com mais de um botão no formulário (name e value, como "Salvar rascunho" e "Concluir"), todos travam durante
// o envio, mas só o que foi apertado gira e diz o que está fazendo; o aviso vai depois de todos.
export function PendingButton({ children, pendingText, className = "", disabled = false, wait, imagesField, name, value, formNoValidate, ariaPressed }: {
  children: ReactNode;
  pendingText: string;
  className?: string;
  disabled?: boolean;
  wait?: InlineScene;
  imagesField?: string;
  name?: string;
  value?: string;
  formNoValidate?: boolean;
  /** Botão que liga e desliga: diz se está escolhido. */
  ariaPressed?: boolean;
}) {
  // Dentro de um ActionForm o envio vai pelo onSubmit, que o useFormStatus não enxerga.
  const status = useFormStatus();
  const actionForm = useContext(ActionFormStatus);
  const pending = status.pending || Boolean(actionForm?.pending);
  const data = status.data ?? actionForm?.data ?? null;
  const statusRef = useRef<HTMLParagraphElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const focusInCard = useRef(false);
  const withImages = imagesField ? data?.get(imagesField) === "on" : false;
  const pressed = pending && (!name || data?.get(name) === value);
  const announce = useCallback((text: string) => {
    if (statusRef.current && text) statusRef.current.textContent = text;
  }, []);
  useEffect(() => {
    if (!wait || !statusRef.current) return;
    statusRef.current.textContent = pressed ? `${pendingText} ${inlineCaption(wait, 0, withImages).time}` : "";
  }, [pressed, pendingText, wait, withImages]);
  useEffect(() => {
    if (pending || !focusInCard.current) return;
    focusInCard.current = false;
    const active = document.activeElement;
    const button = buttonRef.current;
    if ((!active || active === document.body) && button?.isConnected && !button.disabled) button.focus({ preventScroll: true });
  }, [pending]);
  return (
    <>
      <button ref={buttonRef} type="submit" name={name} value={value} formNoValidate={formNoValidate} disabled={pending || disabled} aria-busy={pressed} aria-pressed={ariaPressed} {...(wait ? { [OWN_WAIT_ATTRIBUTE]: "" } : {})} className={`${className} disabled:cursor-wait disabled:opacity-70${pressed && !wait ? " [&>svg:not(.animate-spin)]:hidden" : ""}`}>
        {pressed && !wait ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : null}
        {children}
      </button>
      {wait ? (
        <>
          <p ref={statusRef} role="status" aria-live="polite" className="sr-only" data-testid="pending-status" />
          {pressed ? (
            <WaitCard keyboardFocus={focusInCard}>
              <InlineWait scene={wait} withImages={withImages} announce={announce} />
            </WaitCard>
          ) : null}
        </>
      ) : (
        <p role="status" aria-live="polite" className={pressed ? `mt-2 text-sm text-ink-soft${name ? " order-last" : ""}` : "sr-only"} data-testid="pending-status">
          {pressed ? pendingText : ""}
        </p>
      )}
    </>
  );
}
