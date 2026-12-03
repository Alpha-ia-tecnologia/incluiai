import Link from "next/link";
import { BookOpen } from "lucide-react";
import { buttonCls } from "./form-styles";
import { pillBySlug, readingMinutes } from "@/lib/learning-pills";

export function PillLink({ slug }: { slug: string }) {
  const pill = pillBySlug(slug);
  if (!pill) return null;
  const minutes = readingMinutes(pill);
  return (
    <Link href={`/ajuda/pilulas/${pill.slug}`} className={`${buttonCls("ghost")} px-3`}>
      <BookOpen size={16} aria-hidden className="shrink-0" /> Saiba mais ({minutes} min)<span className="sr-only">: {pill.title}</span>
    </Link>
  );
}
