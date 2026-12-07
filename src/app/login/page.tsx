import Image from "next/image";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { BookOpen, Building2, CircleCheck, GraduationCap, Heart, IdCard, School, Sprout, Users } from "lucide-react";
import { PENDING_CARD_COOKIE } from "@/lib/student-card";
import { getCurrentUser, getPlatformUser } from "@/lib/auth";
import { isPlatformArea } from "@/lib/prisma";
import { currentBrand } from "@/lib/tenant";
import { LoginForm } from "@/components/login-form";
import { afterLoginPath, safeReturnPath } from "@/lib/login-return";
import { param, type SearchParams } from "@/lib/search-params";
import { PlatformLogin } from "@/components/plataforma/platform-login";
import { roleLabel } from "@/lib/roles";
import { demoAccounts } from "@/lib/accounts";
import { DEMO_PASSWORD } from "../../../prisma/demo-data.mjs";

// Contas de demonstração, uma por perfil, na cor de categoria de cada um.
const PROFILES = [
  { role: "secretaria", icon: Building2, color: "var(--sky-soft)" },
  { role: "coordenacao", icon: School, color: "var(--sage-soft)" },
  { role: "professor_sala", icon: GraduationCap, color: "var(--teal-soft)" },
  { role: "professor_aee", icon: BookOpen, color: "var(--peach-soft)" },
  { role: "terapeuta", icon: Heart, color: "var(--rose-soft)" },
  { role: "familia", icon: Users, color: "var(--brand-soft)" },
];

// Login de produto: a marca (do município, quando há), "Entrar", e-mail, senha com olho e uma
// frase de ajuda. O painel das contas de demonstração só existe no ambiente de demonstração;
// fora dele, o login é um cartão só.
// `?voltar=`: depois de entrar, a pessoa volta à página em que estava quando a sessão terminou.
export default async function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = await searchParams;
  const returnTo = safeReturnPath(param(query.voltar));
  if (await isPlatformArea()) {
    if (await getPlatformUser()) redirect(afterLoginPath(returnTo, { platform: true }));
    return <PlatformLogin returnTo={returnTo} />;
  }
  const user = await getCurrentUser();
  if (user) redirect(afterLoginPath(returnTo, { platform: false }));
  const brand = await currentBrand();
  const accounts = await demoAccounts();
  const fromCard = Boolean((await cookies()).get(PENDING_CARD_COOKIE)?.value);
  const cards = PROFILES.flatMap((profile) => {
    const account = accounts.find((item) => item.role === profile.role);
    return account ? [{ ...profile, label: roleLabel(profile.role), email: account.email }] : [];
  });
  const demo = cards.length > 0;

  return (
    <main data-login className="flex min-h-screen items-center justify-center bg-canvas p-3 sm:p-6 lg:p-8">
      <div className={`grid w-full overflow-hidden rounded-3xl bg-paper p-2 shadow-frame sm:p-3 ${demo ? "max-w-[1180px] lg:grid-cols-2" : "max-w-[520px]"}`}>
        <section className="flex flex-col px-5 py-6 sm:px-10 sm:py-9 xl:px-16">
          {brand ? (
            <Link href="/login" className="inline-flex w-fit min-w-0 items-center gap-3 text-ink">
              {brand.logoUrl ? (
                <Image src={brand.logoUrl} alt="" width={48} height={48} unoptimized className="size-12 shrink-0 rounded-2xl border border-line bg-white object-contain p-1" />
              ) : (
                <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-paper"><Sprout size={23} strokeWidth={1.7} aria-hidden="true" /></span>
              )}
              <span className="min-w-0"><span className="block font-display text-xl font-semibold leading-tight tracking-tight">{brand.name}</span><span className="block text-sm text-ink-soft">IncluiEdu</span></span>
            </Link>
          ) : (
            <Link href="/login" className="inline-flex w-fit items-center gap-3 text-ink">
              <span className="flex size-11 items-center justify-center rounded-2xl bg-brand text-paper">
                <Sprout size={23} strokeWidth={1.7} aria-hidden="true" />
              </span>
              <span className="font-display text-2xl font-semibold tracking-tight">IncluiEdu<span className="text-ink-soft">.</span></span>
            </Link>
          )}

          <div className="mx-auto w-full max-w-[400px] py-10 sm:py-14">
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-ink sm:text-4xl">Entrar</h1>
            {fromCard ? (
              <p role="status" className="mt-4 flex items-start gap-2 rounded-xl bg-brand-soft px-3.5 py-3 text-sm leading-relaxed text-ink">
                <IdCard size={18} aria-hidden className="mt-0.5 shrink-0 text-brand-strong" /> Você leu o código de uma carteirinha. Entre para abrir o acompanhamento.
              </p>
            ) : null}
            {param(query.aviso) === "senha-criada" ? (
              <p role="status" className="mt-4 flex items-start gap-2 rounded-xl bg-green-soft px-3.5 py-3 text-sm leading-relaxed text-green">
                <CircleCheck size={18} aria-hidden className="mt-0.5 shrink-0" /> Senha criada. Entre com o seu e-mail e a senha nova.
              </p>
            ) : null}
            <div className="mt-8"><LoginForm returnTo={returnTo} /></div>
            <p className="mt-6 text-sm leading-relaxed text-ink-soft">Primeiro acesso ou esqueceu a senha? Peça a quem criou a sua conta: a escola ou a Secretaria de Educação.</p>
          </div>
        </section>

        {demo ? (
          <aside className="surface-navy flex flex-col justify-center rounded-2xl px-5 py-8 sm:rounded-3xl sm:px-8 sm:py-10 xl:px-10" aria-labelledby="demo-title">
            <h2 id="demo-title" className="font-display text-2xl font-bold tracking-tight text-on-navy">Contas de demonstração</h2>
            <p className="mt-2 text-sm leading-relaxed text-on-navy-soft">
              Entre com um destes e-mails. A senha de todas é <strong className="rounded-md bg-paper-raised px-1.5 py-0.5 font-mono font-medium text-ink">{DEMO_PASSWORD}</strong>.
            </p>
            <ul className="mt-6 grid gap-2.5 sm:grid-cols-2">
              {cards.map(({ email, label, icon: Icon, color }) => (
                // O ícone fica na linha do perfil: o e-mail usa a largura toda e não quebra no meio.
                <li key={email} className="min-w-0 rounded-2xl p-4 text-ink" style={{ backgroundColor: color }}>
                  <span className="flex items-center gap-2 text-sm font-medium leading-snug"><Icon size={16} strokeWidth={1.6} aria-hidden="true" className="shrink-0" />{label}</span>
                  <span className="mt-1 block break-words text-sm leading-relaxed text-ink/75">{email}</span>
                </li>
              ))}
            </ul>
          </aside>
        ) : null}
      </div>
    </main>
  );
}
