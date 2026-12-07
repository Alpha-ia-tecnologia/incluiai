import Link from "next/link";
import type { ReactNode } from "react";
import { FileSignature } from "lucide-react";
import { can } from "@/lib/roles";
import { PageHeader } from "@/components/ui";
import { AREA_ICONS } from "@/components/icons";

export type SettingsSection = "seguranca" | "ia" | "autorizacoes";

// Configurações numa tela só: as seções à esquerda (no celular, em cima) e a
// seção aberta à direita. Cada seção continua no próprio endereço.
export function SettingsFrame({ role, current, children }: { role: string; current: SettingsSection; children: ReactNode }) {
  const sections = [
    { key: "seguranca", href: "/conta/seguranca", label: "Segurança da conta", icon: AREA_ICONS.seguranca },
    can(role, "configureAi") ? { key: "ia", href: "/configuracao-ia", label: "Configuração da IA", icon: AREA_ICONS.ia } : null,
    can(role, "configureAi") ? { key: "autorizacoes", href: "/configuracoes/autorizacoes", label: "Autorizações em papel", icon: FileSignature } : null,
  ].filter((section) => section !== null);
  return (
    <>
      <PageHeader title="Configurações" lede={sections.length > 1 ? "Sua conta, a inteligência artificial e as autorizações da rede num só lugar." : "Senha, verificação em duas etapas e sessões da sua conta."} />
      <div className="grid gap-6 lg:grid-cols-[232px_minmax(0,1fr)]">
        <nav aria-label="Seções das configurações" className="self-start lg:sticky lg:top-[calc(var(--sticky-offset,0px)_+_16px)]">
          <ul className="flex flex-wrap gap-1 lg:flex-col">
            {sections.map(({ key, href, label, icon: Icon }) => (
              <li key={key}>
                <Link
                  href={href}
                  aria-current={key === current ? "page" : undefined}
                  className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-ink-soft transition-colors hover:bg-surface-muted hover:text-ink aria-[current=page]:bg-paper-raised aria-[current=page]:font-medium aria-[current=page]:text-ink aria-[current=page]:inset-ring aria-[current=page]:inset-ring-line"
                >
                  <Icon size={18} aria-hidden className="shrink-0" />{label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="min-w-0">{children}</div>
      </div>
    </>
  );
}
