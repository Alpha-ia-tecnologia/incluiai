import "server-only";
import { db } from "./prisma";
import { assertStudentTeam, studentForbidden, type SessionUser } from "./auth";
import { can } from "./roles";
import { DRAFT_MAX_AGE_DAYS, draftIsStale, parseDraftFields, type DraftFields, type DraftKind } from "./form-draft";

export type SavedDraft = { fields: DraftFields; updatedAt: Date };

const staleBefore = (now: Date) => new Date(now.getTime() - DRAFT_MAX_AGE_DAYS * 24 * 60 * 60 * 1000);

/**
 * O rascunho da pessoa para este estudante e formulário. O esquecido há mais de 30 dias, ou de antes do
 * registro atual (`since`: um plano que começou depois dele), é apagado.
 */
export async function loadDraft(user: SessionUser, studentId: string, kind: DraftKind, since: Date | null = null): Promise<SavedDraft | null> {
  if (!can(user.role, "editRecord")) return null;
  const prisma = await db();
  const draft = await prisma.formDraft.findUnique({ where: { userId_studentId_kind: { userId: user.id, studentId, kind } } });
  if (!draft) return null;
  if (draftIsStale(draft.updatedAt, new Date(), since)) {
    await prisma.formDraft.deleteMany({ where: { id: draft.id } });
    return null;
  }
  return { fields: parseDraftFields(draft.fields), updatedAt: draft.updatedAt };
}

/** Guarda o que a pessoa escreveu; de quebra, apaga os rascunhos dela esquecidos há mais de 30 dias. */
export async function storeDraft(user: SessionUser, studentId: string, kind: DraftKind, fields: DraftFields): Promise<Date> {
  if (!can(user.role, "editRecord")) throw studentForbidden();
  await assertStudentTeam(user, studentId);
  const prisma = await db();
  const now = new Date();
  const data = { fields: JSON.stringify(fields) };
  const draft = await prisma.formDraft.upsert({
    where: { userId_studentId_kind: { userId: user.id, studentId, kind } },
    create: { userId: user.id, studentId, kind, ...data },
    update: data,
    select: { updatedAt: true },
  });
  await prisma.formDraft.deleteMany({ where: { userId: user.id, updatedAt: { lt: staleBefore(now) } } });
  return draft.updatedAt;
}

/** Salvo de verdade ou descartado: o rascunho some. */
export async function discardDraft(user: SessionUser, studentId: string, kind: DraftKind): Promise<void> {
  const prisma = await db();
  await prisma.formDraft.deleteMany({ where: { userId: user.id, studentId, kind } });
}
