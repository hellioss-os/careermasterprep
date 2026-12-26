import type { NextRequest } from "next/server";
import { getUser } from "@/lib/auth/user";
import { problem } from "@/server/documents/http";
import { letterResponse } from "@/server/preparation/letter-file";

export async function GET(request: NextRequest, { params }: { params: Promise<{ batchId: string; id: string }> }) {
  const user = await getUser();
  if (!user) return problem(401, "Sign in first.");
  return letterResponse(user, (await params).id, request.nextUrl.searchParams.get("format"));
}
