import { supportInfo } from "./scale.ts";

// Os três degraus de uma atividade sugerida, com o nível de apoio em palavras.
export function supportLadder(objective: { currentSupport: number; targetSupport: number }, interest: string) {
  const current = supportInfo(objective.currentSupport);
  const target = supportInfo(objective.targetSupport);
  return {
    below: `Mais apoio (${current.label.toLowerCase()}): reduzir opções para 2 ou 3, destacar a resposta correta com cor e oferecer ${current.label.toLowerCase()} imediato.`,
    target: `Alvo (${target.label.toLowerCase()}): realizar a tarefa ${target.description.toLowerCase()}, mantendo o tema "${interest}" como âncora.`,
    above: `Menos apoio: retirar a pista, aumentar o número de itens e generalizar para outro contexto (outro colega, outro material, outro momento da rotina).`,
  };
}
