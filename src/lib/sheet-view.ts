// A planilha conferida, como a tela mostra antes de gravar.
type Line = { line: number; name: string };
export type SheetPreview = {
  csv: string;
  ready: (Line & { detail: string })[];
  existing: Line[];
  invalid: (Line & { errors: string[] })[];
  /** Quantos entraram, depois de gravar. */
  imported?: number;
};
