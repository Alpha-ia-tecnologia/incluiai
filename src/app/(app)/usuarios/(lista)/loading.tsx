// No grupo (lista): o esqueleto vale só para a lista de contas, não para as telas com formulário (conta e nova conta).
import { ListLoading } from "@/components/skeleton";

export default function Loading() {
  return <ListLoading label="Carregando as contas" search />;
}
