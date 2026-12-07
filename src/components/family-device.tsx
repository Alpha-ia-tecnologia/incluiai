import { ChevronDown, LogOut, Smartphone } from "lucide-react";
import { rememberDevice } from "@/actions/account";
import { formatDate } from "@/lib/dates";
import { ActionForm } from "@/components/action-form";
import { BUTTON_CLS } from "@/components/form-styles";
import { InstallButton } from "@/components/install-button";
import { PendingButton } from "@/components/pending-button";
import { Card, SectionTitle } from "@/components/ui";

/** O celular da família: entrar sem digitar a senha por 30 dias e pôr o ícone na tela inicial. */
export function FamilyDevice({ rememberedUntil }: { rememberedUntil: Date | null }) {
  return (
    <Card id="celular" className="scroll-mt-24">
      <SectionTitle>Neste celular</SectionTitle>
      {rememberedUntil ? (
        <>
          <p className="text-sm leading-relaxed text-ink">Este aparelho entra sem a senha até {formatDate(rememberedUntil)}.</p>
          <ActionForm action={rememberDevice.bind(null, false)} className="mt-3">
            <PendingButton className={BUTTON_CLS.quiet} pendingText="Esquecendo…"><LogOut size={16} aria-hidden /> Esquecer este aparelho</PendingButton>
          </ActionForm>
        </>
      ) : (
        <>
          <p className="text-sm leading-relaxed text-ink">Entre por 30 dias sem digitar a senha. Ligue só no seu celular: quem abrir o aparelho vê o acompanhamento.</p>
          <ActionForm action={rememberDevice.bind(null, true)} className="mt-3">
            <PendingButton className={BUTTON_CLS.secondary} pendingText="Guardando…"><Smartphone size={16} aria-hidden /> Lembrar neste celular</PendingButton>
          </ActionForm>
        </>
      )}
      <details className="group mt-4 border-t border-line pt-2 [@media(display-mode:minimal-ui)]:hidden [@media(display-mode:standalone)]:hidden">
        <summary className="flex min-h-11 w-fit cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand-strong [&::-webkit-details-marker]:hidden">
          Pôr o IncluiEdu na tela inicial <ChevronDown size={16} aria-hidden className="transition-transform group-open:rotate-180 motion-reduce:transition-none" />
        </summary>
        <ul className="mb-3 mt-1 grid gap-2 text-sm leading-relaxed text-ink">
          <li><strong className="font-medium">Android:</strong> no menu do navegador (os três pontos), toque em “Adicionar à tela inicial”.</li>
          <li><strong className="font-medium">iPhone:</strong> no Safari, toque em Compartilhar e depois em “Adicionar à Tela de Início”.</li>
        </ul>
        <InstallButton />
      </details>
    </Card>
  );
}
