import { expect, it } from "vitest";
import { authErrorMessage } from "@/lib/auth/errors";

// The auth client throws an Error that carries the response body as `.error`.
const thrown = (code: string | undefined, status: number) => Object.assign(new Error("x"), { code: "mapped", status, error: { code, status } });

it("explains a wrong password without saying whether the account exists", () => {
  expect(authErrorMessage(thrown("INVALID_EMAIL_OR_PASSWORD", 401))).toBe("That email and password do not match an account.");
});
it("reads errors that are returned instead of thrown", () => {
  expect(authErrorMessage({ code: "INVALID_OTP", status: 400 })).toMatch(/code is wrong/);
});
it("puts rate limits first and blames the network only when there was no answer", () => {
  expect(authErrorMessage(thrown("INVALID_OTP", 429))).toMatch(/Too many attempts/);
  expect(authErrorMessage(new TypeError("Failed to fetch"))).toMatch(/Could not reach the server/);
  expect(authErrorMessage(thrown(undefined, 500))).toMatch(/did not work/);
});
