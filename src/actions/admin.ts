"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod/v4";
import type { ActionResult } from "@/lib/action-result";
import { formField } from "@/lib/form-data";
import { runAction, runFormAction } from "@/lib/server-action";
import * as schools from "@/lib/schools";
import { SCHOOL_UPLOAD } from "@/lib/school-import";
import type { SheetPreview } from "@/lib/sheet-view";
import { readUploadedText, requiredUpload } from "@/lib/uploads";

const schoolForm = z.object({ name: formField.text(), region: formField.text() });

export async function createSchool(_previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, schoolForm, async (user, data) => {
    await schools.createSchool(user, data);
    revalidatePath("/cadastros");
  });
}

const sheetForm = z.object({ intent: formField.text(20), csv: z.string().default("") });

const schoolPreview = ({ ready, existing, invalid }: schools.SchoolSheet, csv: string): SheetPreview => ({
  csv, existing: existing.map(({ line, name }) => ({ line, name })), invalid: invalid.map(({ line, name, errors }) => ({ line, name, errors })),
  ready: ready.map(({ line, name, values }) => ({ line, name, detail: [values!.region, values!.inepCode ? `INEP ${values!.inepCode}` : ""].filter(Boolean).join(" · ") })),
});

export async function importSchools(_previous: unknown, formData: FormData): Promise<ActionResult<SheetPreview>> {
  return runFormAction(formData, sheetForm, async (user, form) => {
    if (form.intent === "importar") {
      const sheet = await schools.importSchoolSheet(user, form.csv);
      revalidatePath("/cadastros");
      return { ...schoolPreview(sheet, form.csv), imported: sheet.ready.length };
    }
    const text = await readUploadedText(requiredUpload(formData.get("file"), SCHOOL_UPLOAD));
    return schoolPreview(await schools.checkSchoolSheet(user, text), text);
  });
}

const classForm = z.object({ schoolId: formField.text(), name: formField.text(), gradeYear: formField.optionalText(), shift: formField.text() });

export async function createClass(_previous: unknown, formData: FormData): Promise<ActionResult> {
  return runFormAction(formData, classForm, async (user, data) => {
    await schools.saveClass(user, data);
    revalidatePath("/cadastros");
    revalidatePath("/estudantes/novo");
  });
}

export async function deleteClass(classId: string): Promise<ActionResult> {
  return runAction(async (user) => {
    await schools.deleteClass(user, classId);
    revalidatePath("/cadastros");
  });
}
