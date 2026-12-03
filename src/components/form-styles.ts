export const inputBoxCls = "min-h-11 min-w-0 rounded-control border border-line bg-paper px-3.5 py-2 text-sm text-ink";
export const inputCls = `${inputBoxCls} w-full`;
export const textareaCls = `${inputCls} min-h-24 leading-relaxed`;
export const labelCls = "mb-2 block text-sm font-medium text-ink";
export const hintCls = "mb-2 text-sm leading-relaxed text-ink-soft";
export const choiceCls = "flex min-h-12 cursor-pointer items-center gap-3 rounded-control border border-line bg-paper px-3 py-3 text-sm text-ink has-checked:border-brand has-checked:bg-brand-soft";
export const linkCls = "font-medium text-brand-strong underline underline-offset-4";

// Botões: uma base só, com cantos de 10 px (a pílula fica para filtros e
// etiquetas). Ícone à esquerda do texto; a seta só em "continuar/avançar".
// - primary: a ação mais importante, uma por área;
// - secondary: ações frequentes ao lado da principal;
// - quiet: ações de apoio (Imprimir, Exportar, Filtrar);
// - ghost: ações em linhas de tabela e barras de ferramentas;
// - danger / dangerOutline: excluir, desativar, revogar (sempre com confirmação).
// Tamanhos: sm 36 px (com área de toque invisível de 44 px), md 44 px, lg 52 px.
const buttonBase = "relative inline-flex items-center justify-center gap-2 rounded-control font-medium transition-colors disabled:pointer-events-none disabled:opacity-60 [&>svg]:shrink-0";
const TONES = {
  primary: "bg-action text-on-action hover:bg-action-hover",
  secondary: "bg-action-soft text-action-ink inset-ring inset-ring-action-soft-line hover:bg-action-soft-hover",
  quiet: "border border-line bg-paper-raised text-ink hover:border-ink-soft",
  ghost: "text-action-ink hover:bg-action-soft",
  danger: "text-coral hover:bg-coral-soft",
  dangerOutline: "border border-coral/40 bg-paper-raised text-coral hover:bg-coral-soft",
};
export type ButtonVariant = keyof typeof TONES;
export type ButtonSize = "sm" | "md" | "lg";
const HIT_AREA = "after:absolute after:-inset-1 after:content-['']";
const SIZES: Record<ButtonSize, string> = {
  sm: `min-h-9 px-3 py-1.5 text-sm ${HIT_AREA}`,
  md: "min-h-11 px-4 py-2.5 text-sm",
  lg: "min-h-13 px-6 py-3 text-base",
};
const ICON_SIZES: Record<ButtonSize, string> = { sm: `size-9 ${HIT_AREA}`, md: "size-11", lg: "size-13" };

export function buttonCls(variant: ButtonVariant = "primary", size: ButtonSize = "md") {
  return `${buttonBase} ${TONES[variant]} ${SIZES[size]}`;
}
/** Botão quadrado, só com o ícone (o nome vai no aria-label e na dica). */
export function iconButtonCls(variant: ButtonVariant = "ghost", size: ButtonSize = "md") {
  return `${buttonBase} tip-host ${TONES[variant]} ${ICON_SIZES[size]}`;
}

export const BUTTON_CLS: Record<ButtonVariant, string> = {
  primary: buttonCls("primary"),
  secondary: buttonCls("secondary"),
  quiet: buttonCls("quiet"),
  ghost: buttonCls("ghost"),
  danger: buttonCls("danger"),
  dangerOutline: buttonCls("dangerOutline"),
};

/** Item de menu (Mais ações, menu da pessoa). */
export const menuItemCls = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-ink hover:bg-brand-soft [&>svg]:shrink-0 [&>svg]:text-ink-soft";
export const menuDangerCls = "flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-coral hover:bg-coral-soft [&>svg]:shrink-0";
