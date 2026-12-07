import type { Metadata } from "next";
import { JetBrains_Mono, Noto_Sans } from "next/font/google";
import "./globals.css";
import { TEXT_SCALE_SCRIPT } from "@/lib/text-scale";
import { ConnectionNotice } from "@/components/connection-notice";
import { VLibras } from "@/components/vlibras";
import { currentTenant } from "@/lib/prisma";
import { brandOf, brandVersion } from "@/lib/tenant";
import { brandCss, derivePalette } from "@/lib/branding/palette";
import { TITLE_SUFFIX } from "@/lib/page-title";

const noto = Noto_Sans({
  variable: "--font-noto",
  subsets: ["latin"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

const DESCRIPTION = "Plataforma municipal de acompanhamento do AEE: perfil funcional, plano individual, diário de acompanhamento e painel de gestão.";

// A marca e o estado do município vêm do endereço de cada pedido; o build não
// conhece PLATFORM_DOMAIN, então nenhuma rota pode sair pré-renderizada.
export const dynamic = "force-dynamic";

// Cada tela dá o próprio título ("Plano", "Estudantes"), que ganha o nome do produto no fim;
// o leitor de tela anuncia a troca de tela por ele. Sem título próprio (o login), fica o da marca.
export async function generateMetadata(): Promise<Metadata> {
  const tenant = await currentTenant();
  const site = tenant.kind === "municipio" && tenant.municipality ? `IncluiEdu — ${tenant.municipality.name}`
    : tenant.kind === "plataforma" ? "IncluiEdu — Administração da plataforma"
    : "IncluiEdu — Inteligência Municipal para Educação Inclusiva";
  const title = { default: site, template: `%s · ${TITLE_SUFFIX}` };
  const municipality = tenant.kind === "municipio" ? tenant.municipality : null;
  // O ícone da tela inicial é o do município; o painel da plataforma e os endereços neutros não têm.
  if (tenant.kind !== "unico" && !municipality) return { title, description: DESCRIPTION, icons: { icon: "/icone.svg" } };
  const version = municipality ? `?${brandVersion(municipality)}` : "";
  return {
    title,
    description: DESCRIPTION,
    manifest: `/marca/manifesto${version}`,
    icons: { icon: municipality?.logoType ? `/marca/icone/48${version}` : "/icone.svg", apple: { url: `/marca/icone/180${version}`, sizes: "180x180" } },
    // Sem "capable": no iPhone o ícone abre no Safari, com o voltar dele.
    appleWebApp: { title: "IncluiEdu", capable: false },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const tenant = await currentTenant();
  const brand = tenant.kind === "municipio" && tenant.municipality?.status === "ativo" ? brandOf(tenant.municipality) : null;
  const css = brand ? brandCss(derivePalette(brand.colors)) : "";
  return (
    // suppressHydrationWarning: o script abaixo marca o tamanho do texto escolhido
    // antes de o React assumir a página.
    <html lang="pt-BR" className={`${noto.variable} ${jetbrains.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: TEXT_SCALE_SCRIPT }} />
        {css ? <style dangerouslySetInnerHTML={{ __html: css }} /> : null}
      </head>
      <body className="min-h-full">
        {children}
        <ConnectionNotice />
        <VLibras />
      </body>
    </html>
  );
}
