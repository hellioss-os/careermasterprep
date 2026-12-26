import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import { requireUser, type CurrentUser } from "./auth/user";
import { UserError } from "./errors";

export type ActionResult<T = null> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[] | undefined> };

/** Postgres cannot store the NUL character, and nobody types it on purpose. */
function withoutNul(value: unknown): unknown {
  if (typeof value === "string") return value.replaceAll("\0", "");
  if (Array.isArray(value)) return value.map(withoutNul);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withoutNul(v)]));
  return value;
}

/**
 * Wraps a server action: checks the user, validates the input, and turns failures into a result.
 * The handler gets the user as its second argument and must scope every query by user.id.
 */
export function userAction<S extends z.ZodType, T>(schema: S, handler: (input: z.output<S>, user: CurrentUser) => Promise<T>) {
  return async (input: z.input<S>): Promise<ActionResult<T>> => {
    const user = await requireUser();
    const parsed = schema.safeParse(withoutNul(input));
    if (!parsed.success) {
      const { fieldErrors, formErrors } = z.flattenError(parsed.error);
      return {
        ok: false,
        error: formErrors[0] ?? "Check the highlighted fields.",
        fieldErrors: fieldErrors as Record<string, string[] | undefined>,
      };
    }
    try {
      return { ok: true, data: await handler(parsed.data, user) };
    } catch (error) {
      unstable_rethrow(error);
      if (error instanceof UserError) return { ok: false, error: error.message };
      console.error("action failed", { name: error instanceof Error ? error.name : "unknown", at: handler.name });
      return { ok: false, error: "Something went wrong. Reload the page to see what was saved, then try again." };
    }
  };
}
