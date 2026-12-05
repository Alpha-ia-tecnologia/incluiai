"use client";

import { useCallback, useContext, useEffect, useLayoutEffect, useRef, type ReactNode, type RefObject } from "react";
import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { ActionFormStatus } from "@/components/action-form";
import { InlineWait, type InlineScene } from "@/components/garden-wait/garden-wait";
import { inlineCaption } from "@/lib/assistant/garden-scenes";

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

export function PendingButton({ children, pendingText, className = "", disabled = false, wait, imagesField }: {
  children: ReactNode;
  pendingText: string;
  className?: string;
  disabled?: boolean;
  wait?: InlineScene;
  imagesField?: string;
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
  const announce = useCallback((text: string) => {
    if (statusRef.current && text) statusRef.current.textContent = text;
  }, []);
  useEffect(() => {
    if (!wait || !statusRef.current) return;
    statusRef.current.textContent = pending ? `${pendingText} ${inlineCaption(wait, 0, withImages).time}` : "";
  }, [pending, pendingText, wait, withImages]);
  useEffect(() => {
    if (pending || !focusInCard.current) return;
    focusInCard.current = false;
    const active = document.activeElement;
    const button = buttonRef.current;
    if ((!active || active === document.body) && button?.isConnected && !button.disabled) button.focus({ preventScroll: true });
  }, [pending]);
  return (
    <>
      <button ref={buttonRef} type="submit" disabled={pending || disabled} aria-busy={pending} className={`${className} disabled:cursor-wait disabled:opacity-70${pending && !wait ? " [&>svg:not(.animate-spin)]:hidden" : ""}`}>
        {pending && !wait ? <LoaderCircle size={16} className="animate-spin" aria-hidden /> : null}
        {children}
      </button>
      {wait ? (
        <>
          <p ref={statusRef} role="status" aria-live="polite" className="sr-only" data-testid="pending-status" />
          {pending ? (
            <WaitCard keyboardFocus={focusInCard}>
              <InlineWait scene={wait} withImages={withImages} announce={announce} />
            </WaitCard>
          ) : null}
        </>
      ) : (
        <p role="status" aria-live="polite" className={pending ? "mt-2 text-sm text-ink-soft" : "sr-only"} data-testid="pending-status">
          {pending ? pendingText : ""}
        </p>
      )}
    </>
  );
}
