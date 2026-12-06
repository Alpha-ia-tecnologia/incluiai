"use client";

import { useEffect } from "react";
import { loadingWatch } from "@/components/loading-store";

/** Enquanto o esqueleto está na tela, a tela de verdade ainda não chegou: a barra fica e, aos 3 s, avisa. */
export function LoadingHold() {
  useEffect(() => loadingWatch.send("pagina"), []);
  return null;
}
