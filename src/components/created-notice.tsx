"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { CircleCheck } from "lucide-react";

export function CreatedNotice({ children, className = "mb-4" }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
  }, []);
  return (
    <div ref={ref} tabIndex={-1} role="status" className={`${className} flex min-w-0 items-start gap-2 rounded-xl bg-green-soft px-4 py-3 text-sm text-green outline-none print:hidden`}>
      <CircleCheck size={16} aria-hidden className="mt-0.5 shrink-0" />
      <p className="min-w-0">{children}</p>
    </div>
  );
}
