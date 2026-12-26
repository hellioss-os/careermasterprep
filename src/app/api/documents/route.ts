import { getUser } from "@/lib/auth/user";
import { problem, uploadResponse } from "@/server/documents/http";

export const maxDuration = 60;

export async function POST(request: Request) {
  const user = await getUser();
  return user ? uploadResponse(user, request) : problem(401, "Sign in first.");
}
