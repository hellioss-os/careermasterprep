const MESSAGES: Record<string, string> = {
  INVALID_EMAIL_OR_PASSWORD: "That email and password do not match an account.",
  USER_ALREADY_EXISTS: "An account with this email already exists. Sign in instead.",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "An account with this email already exists. Sign in instead.",
  INVALID_EMAIL: "That email address does not look right.",
  PASSWORD_TOO_SHORT: "Use a password of at least 8 characters.",
  INVALID_OTP: "That code is wrong. Check the newest email.",
  OTP_EXPIRED: "That code has expired. Ask for a new one.",
  TOO_MANY_ATTEMPTS: "Too many wrong codes. Ask for a new one.",
};

type Details = { code?: unknown; status?: unknown };
const details = (value: unknown): Details => (value && typeof value === "object" ? value : {});

/**
 * Turns a failed auth call into words. The client usually throws, with the server's answer in `.error`;
 * some calls return the error instead.
 */
export function authErrorMessage(failure: unknown): string {
  const body = details((details(failure) as { error?: unknown }).error ?? failure);
  if (body.status === 429) return "Too many attempts. Wait a minute, then try again.";
  if (typeof body.status !== "number") return "Could not reach the server. Check your connection and try again.";
  return MESSAGES[String(body.code)] ?? "That did not work. Check the details and try again.";
}
