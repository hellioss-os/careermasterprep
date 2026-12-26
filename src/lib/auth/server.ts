import "server-only";
import { createNeonAuth, type NeonAuth } from "@neon/auth/next/server";
import { env } from "@/lib/env";

let instance: NeonAuth | undefined;

export function auth() {
  instance ??= createNeonAuth({
    baseUrl: env().NEON_AUTH_BASE_URL,
    cookies: { secret: env().NEON_AUTH_COOKIE_SECRET },
  });
  return instance;
}
