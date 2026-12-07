import Image from "next/image";
import Link from "next/link";
import { Sprout } from "lucide-react";
import type { MunicipalityBrand } from "@/lib/tenant";

/** A marca no alto do login e dos passos depois dele: a do município, quando há; senão, a do IncluiEdu. */
export function LoginBrand({ brand, className = "" }: { brand: MunicipalityBrand | null; className?: string }) {
  const sprout = (
    <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-brand text-paper">
      <Sprout size={23} strokeWidth={1.7} aria-hidden="true" />
    </span>
  );
  return (
    <Link href="/login" className={`flex w-fit min-w-0 items-center gap-3 text-ink ${className}`}>
      {brand?.logoUrl ? <Image src={brand.logoUrl} alt="" width={48} height={48} unoptimized className="size-12 shrink-0 rounded-2xl border border-line bg-white object-contain p-1" /> : sprout}
      {brand
        ? <span className="min-w-0"><span className="block font-display text-xl font-semibold leading-tight tracking-tight">{brand.name}</span><span className="block text-sm text-ink-soft">IncluiEdu</span></span>
        : <span className="font-display text-2xl font-semibold tracking-tight">IncluiEdu<span className="text-ink-soft">.</span></span>}
    </Link>
  );
}
