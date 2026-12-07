import "server-only";
import { cache } from "react";
import { db } from "./prisma";
import type { SessionUser } from "./auth";
import { AUDIT_ACTION, auditEntry } from "./audit";
import { CONSENT_LABEL } from "./consent";
import { brDay, dayFromInput, formatDate } from "./dates";
import { cleanReportFileName, sniffReportType } from "./health-reports-core";
import { invalidateStudent } from "./invalidate";
import { notifyFamily } from "./notifications";
import { paperRefusal, TERM_ITEMS, type TermField } from "./paper-consent";
import { canManageEnrollment, studentScopeWhere } from "./policy";
import { can } from "./roles";
import { syncCardWithConsent } from "./student-card";
import { UPLOAD_LIMIT_BYTES, requiredUpload } from "./uploads";
import { UserError } from "./user-error";

export const NETWORK_SETTINGS_ID = "rede";

const TERM_UPLOAD = {
  maxBytes: UPLOAD_LIMIT_BYTES.consentTerm,
  missing: "Anexe a foto ou o PDF do termo assinado.",
  tooLarge: "Arquivo grande demais: envie até 10 MB.",
};

export const networkSettings = cache(async () => {
  const prisma = await db();
  return prisma.networkSettings.findUnique({ where: { id: NETWORK_SETTINGS_ID } });
});

export const paperConsentEnabled = async () => (await networkSettings())?.paperConsent ?? false;

/** A Secretaria libera (ou suspende) o termo em papel na rede, depois de conferir com o jurídico ou o encarregado de dados. */
export async function setPaperConsentEnabled(user: SessionUser, enabled: boolean): Promise<void> {
  if (!can(user.role, "configureAi")) throw new UserError("Só a Secretaria libera o termo em papel.", "forbidden");
  const prisma = await db();
  const data = { paperConsent: enabled, paperConsentBy: user.name, paperConsentAt: new Date() };
  await prisma.networkSettings.upsert({ where: { id: NETWORK_SETTINGS_ID }, create: { id: NETWORK_SETTINGS_ID, ...data }, update: data });
}

/** Os estudantes em acompanhamento na escola de quem cuida da matrícula, com a autorização de cada um. */
export async function consentBoard(user: SessionUser) {
  const prisma = await db();
  if (!can(user.role, "management") || !can(user.role, "editRecord")) return [];
  return prisma.student.findMany({
    where: { status: "ativo", ...studentScopeWhere(user) },
    select: {
      id: true, name: true, gradeYear: true, className: true, avatarHue: true, guardianName: true, school: { select: { name: true } },
      consent: { select: { aiUse: true, decidedVia: true, updatedAt: true } },
      userLinks: { where: { user: { role: "familia", deactivatedAt: null } }, select: { user: { select: { lastLoginAt: true } } } },
    },
    orderBy: [{ className: "asc" }, { name: "asc" }],
  });
}

export type PaperConsentInput = Record<TermField, boolean> & { guardianName: string; signedAt: string };

export async function recordPaperConsent(user: SessionUser, studentId: string, input: PaperConsentInput, upload: FormDataEntryValue | null): Promise<void> {
  const prisma = await db();
  const student = await prisma.student.findUnique({ where: { id: studentId }, select: { id: true, schoolId: true, consent: true } });
  if (!student || !canManageEnrollment(user, student)) throw new UserError("Só a coordenação ou a gestão da escola registra o termo.", "forbidden");
  const refusal = paperRefusal({ enabled: await paperConsentEnabled(), consent: student.consent });
  if (refusal) throw new UserError(refusal, "forbidden");
  const guardianName = input.guardianName.trim().replace(/\s+/g, " ").slice(0, 120);
  if (guardianName.length < 3) throw new UserError("Informe quem assinou o termo.");
  const signedAt = dayFromInput(input.signedAt);
  if (!signedAt || brDay(signedAt) > brDay()) throw new UserError("Informe o dia da assinatura, até hoje.");
  const file = requiredUpload(upload, TERM_UPLOAD);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = sniffReportType(bytes);
  if (!mimeType) throw new UserError("Este arquivo não é PDF, JPG nem PNG. Envie o termo em um desses formatos.");

  const choices = { aiUse: input.aiUse, therapistLink: input.therapistLink, card: input.card };
  const signed = `termo em papel de ${formatDate(signedAt)}`;
  // A família lê no histórico o que a escola registrou em nome dela, uma linha por autorização que mudou.
  const changed = TERM_ITEMS.map(({ field }) => field).filter((field) => choices[field] !== (student.consent?.[field] ?? false));
  const logs = changed.map((field) => auditEntry(user, choices[field] ? AUDIT_ACTION.authorized : AUDIT_ACTION.revoked, `${CONSENT_LABEL[field]} (${signed}, assinado por ${guardianName})`));
  const updatedBy = `${user.name}, pelo ${signed}`;
  await prisma.$transaction([
    prisma.paperConsent.create({
      data: {
        studentId, ...choices, guardianName, signedAt,
        fileName: cleanReportFileName(file.name, mimeType), mimeType, size: bytes.byteLength, data: bytes,
        recordedBy: user.name, recordedRole: user.role,
      },
    }),
    prisma.consent.upsert({
      where: { studentId },
      create: { studentId, ...choices, updatedBy, decidedVia: "papel" },
      // O termo não fala dos objetivos: sem a conexão, eles saem junto.
      update: { ...choices, ...(choices.therapistLink ? {} : { therapistGoals: false }), updatedBy, decidedVia: "papel" },
    }),
    ...(logs.length ? logs : [auditEntry(user, AUDIT_ACTION.recorded, `Autorizações (${signed}, assinado por ${guardianName})`)]).map((data) => prisma.accessLog.create({ data: { studentId, ...data } })),
  ]);
  if (changed.includes("card")) await syncCardWithConsent(studentId, choices.card);
  await notifyFamily(studentId, "termo_registrado", `/familia/${studentId}/privacidade`);
  invalidateStudent(studentId);
}

/** O último termo registrado, sem o arquivo. */
export async function lastPaperConsent(studentId: string) {
  const prisma = await db();
  return prisma.paperConsent.findFirst({
    where: { studentId },
    orderBy: { createdAt: "desc" },
    select: { id: true, guardianName: true, signedAt: true, recordedBy: true, createdAt: true, aiUse: true, therapistLink: true, card: true },
  });
}
