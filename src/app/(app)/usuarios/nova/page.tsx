import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KeyRound, LockKeyhole, UserPlus } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { linkableStudents, schoolsFor } from "@/lib/accounts";
import { createAccount } from "@/actions/users";
import { assignableRoles, can, isAccountManager, roleLabel } from "@/lib/roles";
import { isToFill } from "@/lib/enrollment";
import { param, type SearchParams } from "@/lib/search-params";
import { PageHeader, Card } from "@/components/ui";
import { AccountForm } from "@/components/accounts/account-form";
import { Steps } from "@/components/explain";
import { BackLink } from "@/components/back-link";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Nova conta" };

// ?perfil=familia&estudante=ID: "Dar acesso à família", na ficha, abre já com o responsável e o estudante.
export default async function NewAccountPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const [user, query] = await Promise.all([getCurrentUser(), searchParams]);
  if (!user) return redirectToLogin();
  if (!isAccountManager(user.role)) redirect("/");
  const [schools, students] = await Promise.all([schoolsFor(user), linkableStudents(user)]);
  const roles = assignableRoles(user.role);
  const role = roles.find((value) => value === param(query.perfil));
  const student = students.find((item) => item.id === param(query.estudante));
  const guardian = student && role && can(role, "familyPortal") && !isToFill(student.guardianName) ? student.guardianName : "";
  return (
    <>
      {student ? <BackLink href={`/estudantes/${student.id}`}>{student.name}</BackLink> : <BackLink href="/usuarios">Pessoas e acessos</BackLink>}
      <PageHeader title={!student || !role ? "Nova conta" : can(role, "familyPortal") ? "Acesso da família" : `Acesso: ${roleLabel(role)}`} lede={student ? student.name : undefined} />
      <Steps
        label="Como a pessoa passa a entrar"
        className="mb-6"
        items={[
          { icon: UserPlus, label: "Você cria a conta" },
          { icon: KeyRound, label: "Entrega a carta ou a senha" },
          { icon: LockKeyhole, label: "A pessoa cria a própria" },
        ]}
      />
      <Card className="max-w-3xl">
        <AccountForm
          mode="create"
          action={createAccount}
          defaults={role ? { name: guardian, email: "", role, schoolId: null, studentIds: student ? [student.id] : [] } : undefined}
          roles={roles.map((value) => ({ value, label: roleLabel(value) }))}
          schools={schools}
          fixedSchool={Boolean(user.schoolId)}
          students={students.map((student) => ({ id: student.id, name: student.name, detail: `${student.gradeYear} · ${student.className}` }))}
        />
      </Card>
    </>
  );
}
