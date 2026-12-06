import { DAY_MS } from "./dates.ts";
import { can } from "./roles.ts";

/** Uso e adesão por escola (Painel, vista Equipe): se as contas pagas estão em uso e onde falta formação. */
export const ADOPTION_RECENT_DAYS = 30;
export const NO_SCHOOL_LABEL = "Secretaria e contas sem escola";

export type AdoptionAccount = { role: string; schoolId: string | null; studentIds: string[]; lastLoginAt: Date | null };
export type AdoptionRow = { key: string; label: string; accounts: number; recent: number; neverEntered: number; families: number; familiesEntered: number };

const emptyRow = (key: string, label: string): AdoptionRow => ({ key, label, accounts: 0, recent: 0, neverEntered: 0, families: 0, familiesEntered: 0 });

function add(row: AdoptionRow, account: AdoptionAccount, since: number) {
  row.accounts += 1;
  if (account.lastLoginAt && account.lastLoginAt.getTime() >= since) row.recent += 1;
  if (!account.lastLoginAt) row.neverEntered += 1;
  if (can(account.role, "familyPortal")) {
    row.families += 1;
    if (account.lastLoginAt) row.familiesEntered += 1;
  }
}

/**
 * Só contas ativas (as desativadas ficam de fora antes). A equipe conta na escola dela; família e
 * terapeuta, na escola de cada estudante vinculado: com filhos em duas escolas, aparece nas duas,
 * e o total a conta uma vez. Escola sem conta nenhuma aparece zerada.
 */
export function adoptionBySchool({ accounts, schools, studentSchool, now }: {
  accounts: AdoptionAccount[];
  schools: { id: string; name: string }[];
  studentSchool: Map<string, string>;
  now: Date;
}): { rows: AdoptionRow[]; total: AdoptionRow } {
  const since = now.getTime() - ADOPTION_RECENT_DAYS * DAY_MS;
  const bySchool = new Map(schools.map((school) => [school.id, emptyRow(school.id, school.name)]));
  const noSchool = emptyRow("", NO_SCHOOL_LABEL);
  const total = emptyRow("total", "Toda a rede");
  for (const account of accounts) {
    const ids = account.schoolId ? [account.schoolId] : account.studentIds.flatMap((id) => studentSchool.get(id) ?? []);
    const rows = [...new Set(ids)].flatMap((id) => bySchool.get(id) ?? []);
    for (const row of rows.length ? rows : [noSchool]) add(row, account, since);
    add(total, account, since);
  }
  return { rows: [...bySchool.values(), ...(noSchool.accounts ? [noSchool] : [])], total };
}
