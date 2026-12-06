// O título da aba vai do mais específico ao mais geral: "Plano · Dante Oliveira · IncluiEdu".
// O layout raiz põe o sufixo; a ficha do estudante e o planejamento põem o próprio nome no meio
// (um modelo de título vale só para os filhos e não soma com o de cima, por isso o sufixo repetido).
export const TITLE_SUFFIX = "IncluiEdu";

/** Ficha ou planejamento que não existe (a página vira 404): o título diz isso em todas as abas,
 *  e não "Plano". Um modelo sem %s troca o título de cada filho por ele mesmo. */
export const NOT_FOUND_TITLE = { absolute: `Página não encontrada · ${TITLE_SUFFIX}`, template: `Página não encontrada · ${TITLE_SUFFIX}` };

/** Modelo de título dos filhos de um layout com nome próprio (estudante, planejamento). */
export function titleWithin(name: string) {
  return { default: name, template: `%s · ${name} · ${TITLE_SUFFIX}` };
}
