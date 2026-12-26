import type { NextRequest } from "next/server";
import { getUser } from "@/lib/auth/user";
import { exportResponse } from "@/server/cv/export";
import { problem } from "@/server/documents/http";

export const maxDuration = 60;

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await getUser();
  if (!user) return problem(401, "Sign in first.");
  return exportResponse({ id: user.id, timeZone: user.profile.timeZone }, (await params).id, request.nextUrl.searchParams.get("format"));
}
