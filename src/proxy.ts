import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth/server";

/** Sends signed-out visitors to sign-in. Pages, actions and routes still check the user themselves. */
export default function proxy(request: NextRequest) {
  return auth().middleware({ loginUrl: "/auth/sign-in", publicRoutes: ["/", "/offline", "/api/health"] })(request);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|icons/|manifest.webmanifest|sw.js).*)"],
};
