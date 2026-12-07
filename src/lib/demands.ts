import { SMALL_NUMBER, smallNumber } from "./assessment.ts";
import { splitItems } from "./format.ts";

// Demandas da rede: o que o estudo de caso indicou e o que o PAEE prevê, somados.

type Study = { recursos?: string | null; necessidades?: string | null; encaminhamentos?: string | null };
type Plan = { supportStaff?: string | null; assistiveTech?: string | null; networkDemands?: string | null; aeeServices?: string | null };
export type DemandStudent = {
  id: string; name: string; school: { id: string; name: string; region: string };
  supportProfessional: boolean;
  /** Só o estudo de caso concluído. */
  study: Study | null;
  /** Só o plano ativo. */
  plan: Plan | null;
};

const among = (text: string | null | undefined, options: string[]) => splitItems(text ?? "").some((item) => options.includes(item));
const studied = (field: keyof Study, options: string[]) => (study: Study) => among(study[field], options);

const MOBILIARIO = "Mobiliário adaptado";
// As opções de "avaliado: não precisa" do PAEE não são demanda.
const NOT_TECH = [MOBILIARIO, "Avaliado: não há necessidade"];

/** `indicated` nulo: o estudo de caso não tem esse campo. `planned` nulo: o plano não tem. `met`: já atendido, quando o cadastro diz. */
type Demand = {
  key: string; label: string; /** Cabeçalho de coluna estreita. */ short: string;
  indicated: ((study: Study) => boolean) | null;
  planned: ((plan: Plan) => boolean) | null;
  met?: (student: DemandStudent) => boolean;
};

export const DEMANDS: readonly Demand[] = [
  { key: "sala_recursos", short: "Sala de recursos", label: "AEE na sala de recursos", indicated: studied("recursos", ["AEE na sala de recursos"]), planned: (plan) => splitItems(plan.aeeServices ?? "").length > 0 },
  {
    key: "apoio", short: "Apoio", label: "Profissional de apoio", indicated: studied("recursos", ["Profissional de apoio"]),
    planned: (plan) => among(plan.supportStaff, ["Profissional de apoio escolar"]), met: (student) => student.supportProfessional,
  },
  {
    key: "interprete", short: "Intérprete", label: "Intérprete de Libras ou guia-intérprete", indicated: studied("recursos", ["Intérprete de Libras", "Guia-intérprete"]),
    planned: (plan) => among(plan.supportStaff, ["Tradutor e intérprete de Libras", "Guia-intérprete"]),
  },
  { key: "transporte", short: "Transporte", label: "Transporte acessível", indicated: studied("recursos", ["Transporte acessível"]), planned: null },
  {
    key: "tecnologia", short: "Tecnologia", label: "Tecnologia assistiva e comunicação alternativa",
    indicated: (study) => among(study.recursos, ["Prancha de comunicação"]) || among(study.necessidades, ["Tecnologia assistiva", "Comunicação alternativa e aumentativa"]),
    planned: (plan) => splitItems(plan.assistiveTech ?? "").some((item) => !NOT_TECH.includes(item)),
  },
  { key: "mobiliario", short: "Mobiliário", label: MOBILIARIO, indicated: studied("recursos", [MOBILIARIO]), planned: (plan) => among(plan.assistiveTech, [MOBILIARIO]) },
  { key: "formacao", short: "Formação", label: "Formação da equipe", indicated: null, planned: (plan) => splitItems(plan.networkDemands ?? "").some((item) => item.startsWith("Formação")) },
  { key: "saude", short: "Saúde", label: "Rede de saúde", indicated: studied("encaminhamentos", ["Rede de saúde", "Avaliação oftalmológica", "Avaliação auditiva"]), planned: (plan) => among(plan.networkDemands, ["Rede de saúde"]) },
  {
    key: "protecao", short: "Proteção", label: "Assistência social ou Conselho Tutelar", indicated: studied("encaminhamentos", ["Assistência social (CRAS ou CREAS)", "Conselho Tutelar"]),
    planned: (plan) => among(plan.networkDemands, ["Assistência social (CRAS ou CREAS)", "Conselho Tutelar"]),
  },
];

export type DemandRow = {
  key: string; label: string; short: string;
  /** Quem precisa, pelo estudo ou pelo plano. */
  needs: DemandStudent[];
  indicated: DemandStudent[] | null;
  planned: DemandStudent[] | null;
  /** Indicado no estudo de caso e ainda fora do plano. */
  missing: DemandStudent[] | null;
  met: DemandStudent[] | null;
  /** Quantos precisam, por escola. */
  bySchool: { region: string; school: string; schoolId: string; value: number; missing: number }[];
};

export function demandRows(students: readonly DemandStudent[]): DemandRow[] {
  return DEMANDS.map(({ key, label, short, indicated, planned, met }) => {
    const inStudy = (student: DemandStudent) => Boolean(indicated && student.study && indicated(student.study));
    const inPlan = (student: DemandStudent) => Boolean(planned && student.plan && planned(student.plan));
    const needs = students.filter((student) => inStudy(student) || inPlan(student));
    const missing = indicated && planned ? needs.filter((student) => inStudy(student) && !inPlan(student)) : null;
    const bySchool = [...new Map(needs.map((student) => [student.school.id, student.school])).values()]
      .map((school) => ({
        region: school.region, school: school.name, schoolId: school.id,
        value: needs.filter((student) => student.school.id === school.id).length,
        missing: missing?.filter((student) => student.school.id === school.id).length ?? 0,
      }))
      .sort((a, b) => b.value - a.value || a.school.localeCompare(b.school, "pt-BR"));
    return {
      key, label, short, needs,
      indicated: indicated ? students.filter(inStudy) : null,
      planned: planned ? students.filter(inPlan) : null,
      missing,
      met: met ? needs.filter(met) : null,
      bySchool,
    };
  });
}

/**
 * As parcelas de um total: escondido um número só, a subtração o revelaria; então a menor das
 * outras também sai.
 */
export function maskedCounts(values: readonly number[]): string[] {
  const shown = values.map(smallNumber);
  const hidden = values.filter((value) => value > 0 && value < SMALL_NUMBER).length;
  const others = values.filter((value) => value >= SMALL_NUMBER);
  if (hidden !== 1 || !others.length) return shown;
  shown[values.lastIndexOf(Math.min(...others))] = "—";
  return shown;
}
