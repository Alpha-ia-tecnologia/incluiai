import { EMAIL_RE } from "./accounts-core.ts";
import { readSheet, type SheetRow } from "./csv.ts";
import { accountSchool, isLinkedRole, roleLabel, type Role } from "./roles.ts";
import { normalizeName } from "./student-identity.ts";
import { UPLOAD_LIMIT_BYTES } from "./uploads.ts";

export type AccountSheetValues = { name: string; email: string; role: Role; schoolId: string | null; studentIds: string[] };

/** O que quem importa pode atribuir: perfis, escolas e estudantes. */
export type AccountSheetContext = {
  roles: readonly Role[];
  schools: { id: string; name: string; inepCode: string | null }[];
  fixedSchoolId: string | null;
  students: { id: string; name: string }[];
};

export const ACCOUNT_UPLOAD = {
  maxBytes: UPLOAD_LIMIT_BYTES.studentSheet,
  missing: "Escolha o arquivo da planilha (.csv).",
  tooLarge: "Arquivo grande demais. Divida a planilha em partes de até 300 contas.",
};

const EXAMPLE_DOMAIN = "@exemplo.com";

export const ACCOUNT_TEMPLATE = "﻿" + [
  "nome;email;perfil;escola;estudantes",
  `Nome da Professora;professora${EXAMPLE_DOMAIN};Professora do AEE;EMEF Exemplo Um;`,
  `Nome do Responsável;responsavel${EXAMPLE_DOMAIN};Família;;Nome do Estudante`,
].join("\r\n") + "\r\n";

const plain = (text: string) => text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, " ").trim();

// Só "Secretaria de Educação" por extenso: "secretária" é também a da escola, que não pode ganhar a rede inteira.
const ROLE_WORDS: [RegExp, Role][] = [
  [/\baee\b/, "professor_aee"],
  [/^secretaria (municipal )?de educacao$/, "secretaria"],
  [/^(profissional de )?apoio$|^cuidador|^mediador|^monitor/, "apoio"],
  [/^coordena/, "coordenacao"],
  [/^gesta|^gestor|^direcao|^diretor/, "gestao"],
  [/^professor|^regente|^sala comum$/, "professor_sala"],
  [/^familia|^responsavel|^mae$|^pai$|^avo$/, "familia"],
  [/^terapeuta/, "terapeuta"],
];
const roleOf = (text: string): Role | null => ROLE_WORDS.find(([words]) => words.test(plain(text)))?.[1] ?? null;

function schoolOf(text: string, { schools, fixedSchoolId }: AccountSheetContext): { id: string | null; problem: string | null } {
  if (fixedSchoolId && !text) return { id: fixedSchoolId, problem: null };
  if (!text) return { id: null, problem: "escola em branco" };
  const found = schools.filter((school) => normalizeName(school.name) === normalizeName(text) || (school.inepCode !== null && school.inepCode === text.replace(/\D/g, "")));
  if (found.length > 1) return { id: null, problem: `há mais de uma escola chamada "${text}": use o código INEP` };
  return found.length ? { id: found[0].id, problem: null } : { id: null, problem: `escola "${text}" não encontrada` };
}

function studentsOf(text: string, { students }: AccountSheetContext): { ids: string[]; problems: string[] } {
  const names = text.split(/[/|,]/).map((name) => name.trim()).filter(Boolean);
  if (!names.length) return { ids: [], problems: ["estudante em branco"] };
  const ids: string[] = [];
  const problems: string[] = [];
  for (const name of names) {
    const found = students.filter((student) => normalizeName(student.name) === normalizeName(name));
    if (found.length === 1) ids.push(found[0].id);
    else problems.push(found.length ? `há mais de um estudante chamado "${name}": crie esta conta em Nova conta` : `estudante "${name}" não está entre os da escola`);
  }
  return { ids: [...new Set(ids)], problems };
}

export function readAccountSheet(text: string, context: AccountSheetContext): { rows: SheetRow<AccountSheetValues>[]; problem: string | null } {
  const sheet = readSheet(text, {
    aliases: {
      name: ["nome", "nome_completo", "pessoa"], email: ["email", "e_mail"], role: ["perfil", "funcao", "cargo"],
      school: ["escola", "unidade"], students: ["estudantes", "estudante", "alunos", "aluno"],
    },
    required: ["name", "email", "role"], maxRows: 300, maxBytes: ACCOUNT_UPLOAD.maxBytes, noun: "contas",
  });
  if (sheet.problem !== null) return { rows: [], problem: sheet.problem };
  const seen = new Map<string, number>();
  const rows = sheet.lines.map(({ line, cell }): SheetRow<AccountSheetValues> => {
    const name = cell("name").slice(0, 120);
    const email = cell("email").toLowerCase();
    const errors: string[] = [];
    if (email.endsWith(EXAMPLE_DOMAIN)) errors.push("linha de exemplo do modelo: apague antes de importar");
    if (name.length < 3) errors.push("nome em branco ou curto demais");
    if (!EMAIL_RE.test(email) || email.length > 160) errors.push(`e-mail "${email}": confira`);
    const role = roleOf(cell("role"));
    const allowed = role !== null && context.roles.includes(role);
    if (!role) errors.push(`perfil "${cell("role")}": não reconhecido`);
    else if (!allowed) errors.push(`você não cria contas de ${roleLabel(role)}`);
    let schoolId: string | null = null;
    let studentIds: string[] = [];
    if (role && allowed && isLinkedRole(role)) {
      const found = studentsOf(cell("students"), context);
      studentIds = found.ids;
      errors.push(...found.problems);
    } else if (role && allowed && accountSchool(role) !== "nenhuma") {
      const found = schoolOf(cell("school"), context);
      schoolId = found.id;
      // Em Nova conta, coordenação e gestão sem escola veem a rede toda; na planilha, uma célula vazia não dá esse acesso.
      if (found.problem) errors.push(found.problem);
    }
    const first = seen.get(email);
    if (first) errors.push(`e-mail repetido na planilha (linha ${first})`);
    else seen.set(email, line);
    return { line, name, values: errors.length || !role ? null : { name, email, role, schoolId, studentIds }, errors };
  });
  return { rows, problem: null };
}
