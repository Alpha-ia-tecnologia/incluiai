import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KeyRound, LockKeyhole, UserPlus } from "lucide-react";
import { getCurrentUser } from "@/lib/auth";
import { linkableStudents, schoolsFor } from "@/lib/accounts";
import { createAccount } from "@/actions/users";
import { assignableRoles, isAccountManager, roleLabel } from "@/lib/roles";
import { PageHeader, Card } from "@/components/ui";
import { AccountForm } from "@/components/accounts/account-form";
import { Steps } from "@/components/explain";
import { BackLink } from "@/components/back-link";
import { redirectToLogin } from "@/lib/login-redirect";

export const metadata: Metadata = { title: "Nova conta" };

export default async function NewAccountPage() {
  const user = await getCurrentUser();
  if (!user) return redirectToLogin();
  if (!isAccountManager(user.role)) redirect("/");
  const [schools, students] = await Promise.all([schoolsFor(user), linkableStudents(user)]);
  return (
    <>
      <BackLink href="/usuarios">Pessoas e acessos</BackLink>
      <PageHeader title="Nova conta" />
      <Steps
        label="Como a pessoa passa a entrar"
        className="mb-6"
        items={[
          { icon: UserPlus, label: "Você cria a conta" },
          { icon: KeyRound, label: "Entrega a senha temporária" },
          { icon: LockKeyhole, label: "A pessoa cria a própria" },
        ]}
      />
      <Card className="max-w-3xl">
        <AccountForm
          mode="create"
          action={createAccount}
          roles={assignableRoles(user.role).map((value) => ({ value, label: roleLabel(value) }))}
          schools={schools}
          fixedSchool={Boolean(user.schoolId)}
          students={students.map((student) => ({ id: student.id, name: student.name, detail: `${student.gradeYear} · ${student.className}` }))}
        />
      </Card>
    </>
  );
}
