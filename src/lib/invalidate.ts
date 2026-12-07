import "server-only";
import { revalidatePath } from "next/cache";

export function invalidateStudent(studentId: string): void {
  revalidatePath("/estudantes/[id]", "layout");
  revalidatePath("/estudantes");
  revalidatePath("/");
  revalidatePath(`/familia/${studentId}`);
  revalidatePath(`/familia/${studentId}/privacidade`);
  revalidatePath("/terapeuta");
}

/** A página da própria conta: a da rede e a de quem administra a plataforma. */
export function revalidateAccount(): void {
  revalidatePath("/conta/seguranca");
  revalidatePath("/plataforma/conta");
}
