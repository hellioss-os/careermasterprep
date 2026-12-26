import { getUser } from "@/lib/auth/user";
import { deleteResponse, downloadResponse, problem } from "@/server/documents/http";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Context) {
  const user = await getUser();
  return user ? downloadResponse(user, (await params).id) : problem(401, "Sign in first.");
}

export async function DELETE(request: Request, { params }: Context) {
  const user = await getUser();
  return user ? deleteResponse(user, (await params).id, request) : problem(401, "Sign in first.");
}
