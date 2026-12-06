"use server";

import { redirect } from "next/navigation";
import type { ActionResult } from "@/lib/action-result";
import { runAction } from "@/lib/server-action";
import { saveClassLessons } from "@/lib/class-records";
import { classLessonDay, classSavedHref } from "@/lib/class-lessons";

/** A aula da turma de uma vez; volta à folha vazia com o aviso de quantas aulas e faltas. */
export async function saveClassLesson(key: string, _previous: unknown, formData: FormData): Promise<ActionResult> {
  return runAction(async (user) => {
    const text = (name: string) => {
      const value = formData.get(name);
      return typeof value === "string" ? value : null;
    };
    const counts = await saveClassLessons(user, key, {
      read: text,
      lessonDay: classLessonDay(text("lessonDayChoice") ?? "", text("lessonDayOther") ?? ""),
      authorRole: text("authorRole") ?? "",
    });
    redirect(classSavedHref(key, counts));
  });
}
