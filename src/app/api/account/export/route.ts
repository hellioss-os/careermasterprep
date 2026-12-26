import { getUser } from "@/lib/auth/user";
import { exportAccount } from "@/server/account/export";

export async function GET() {
  const user = await getUser();
  if (!user) return Response.json({ error: "Sign in first." }, { status: 401 });
  const data = { email: user.email, ...(await exportAccount(user.id)) };
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": 'attachment; filename="masterprep-export.json"',
      "cache-control": "private, no-store",
    },
  });
}
