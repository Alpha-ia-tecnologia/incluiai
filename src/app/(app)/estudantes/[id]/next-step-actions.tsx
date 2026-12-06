"use client";

import { usePathname } from "next/navigation";
import { JOURNEY_STEPS, actionHere, tabOf, type StudentNextStep } from "@/lib/student-journey";
import { ButtonLink } from "@/components/ui";
import { PART_ICONS, TAB_ICONS } from "@/components/icons";

// Os botões da ficha: o passo mais urgente que leva a outra aba e, ao lado, o plano.
// Na aba do passo, o passo já está na tela; o botão passa ao seguinte, ou some.
export function NextStepActions({ actions, planHref }: { actions: StudentNextStep[]; planHref: string }) {
  const pathname = usePathname();
  const action = actionHere(actions, pathname);
  const Icon = action ? TAB_ICONS[JOURNEY_STEPS[action.step - 1].path] ?? PART_ICONS.registro : null;
  const showPlan = pathname !== planHref && (!action || tabOf(action.href) !== planHref);
  return (
    <>
      {/* No celular, a aba Plano fica logo abaixo: o botão sairia repetido numa segunda linha. */}
      {showPlan ? <ButtonLink href={planHref} variant="quiet" icon={PART_ICONS.plano} className="max-sm:hidden">Abrir plano</ButtonLink> : null}
      {action ? (
        <ButtonLink href={action.href} icon={Icon ?? undefined} title={action.description} className="max-sm:order-first">
          <span className="sr-only">Próximo passo: </span>{action.short}
        </ButtonLink>
      ) : null}
    </>
  );
}
