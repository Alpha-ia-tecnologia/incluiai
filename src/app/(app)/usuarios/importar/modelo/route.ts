import { getCurrentUser } from "@/lib/auth";
import { ACCOUNT_TEMPLATE } from "@/lib/account-import";
import { unavailableResponse } from "@/lib/tenant";

export async function GET() {
  const unavailable = await unavailableResponse();
  if (unavailable) return unavailable;
  if (!(await getCurrentUser())) return new Response("Entre na plataforma para baixar o modelo.", { status: 401 });
  return new Response(ACCOUNT_TEMPLATE, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="modelo-contas.csv"', "Cache-Control": "no-store" },
  });
}
