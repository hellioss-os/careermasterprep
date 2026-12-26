import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";

/**
 * Sends signed-out visitors to sign-in. Pages and actions still check the user themselves. API routes are let
 * through so they can answer 401 themselves; a redirect would look like a successful page to a script.
 */
export default function proxy(request: NextRequest) {
  return auth().middleware({ loginUrl: "/auth/sign-in", publicRoutes: ["/", "/offline", "/api"] })(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icons/|manifest.webmanifest|sw.js).*)"],
};
