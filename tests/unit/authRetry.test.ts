import { describe, expect, it } from "vitest";
import { ServiceBusyError, isRetryableAuthError, withTimeout } from "@/lib/authRetry";

describe("telling 'server busy' from 'signed out'", () => {
  it("treats network and 5xx auth errors as busy, not signed out", () => {
    expect(isRetryableAuthError({ name: "AuthRetryableFetchError", status: 0 })).toBe(true);
    expect(isRetryableAuthError({ name: "AuthApiError", status: 504 })).toBe(true);
    expect(isRetryableAuthError(new ServiceBusyError())).toBe(true);
    expect(isRetryableAuthError({ name: "AuthSessionMissingError", status: 400 })).toBe(false);
    expect(isRetryableAuthError({ name: "AuthApiError", status: 401 })).toBe(false);
    expect(isRetryableAuthError(null)).toBe(false);
  });
  it("gives up on a call that never answers", async () => {
    await expect(withTimeout(new Promise(() => {}), 20)).rejects.toBeInstanceOf(ServiceBusyError);
    await expect(withTimeout(Promise.resolve(5), 20)).resolves.toBe(5);
    await expect(withTimeout(Promise.reject(new Error("boom")), 20)).rejects.toThrow("boom");
  });
});
