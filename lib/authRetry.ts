// When Supabase is slow or down for a moment, its auth calls fail with a
// network/5xx error (or never answer). That must not look like "signed out" —
// it used to throw everyone out of a live class. These helpers tell the two
// apart and put a time limit on the call.
export class ServiceBusyError extends Error {
  constructor(msg = "The server is busy — reconnecting…") { super(msg); this.name = "ServiceBusyError"; }
}
// A Supabase auth error that means "try again", not "you are signed out".
export const isRetryableAuthError = (e: unknown): boolean => {
  const x = e as { name?: string; status?: number } | null;
  if (!x) return false;
  return x.name === "AuthRetryableFetchError" || x.name === "ServiceBusyError" || (typeof x.status === "number" && (x.status === 0 || x.status >= 500));
};
// Give up on a call after `ms` (the database not answering), with a ServiceBusyError.
export function withTimeout<T>(p: PromiseLike<T>, ms = 8000): Promise<T> {
  return new Promise<T>((ok, no) => {
    const t = setTimeout(() => no(new ServiceBusyError()), ms);
    Promise.resolve(p).then((v) => { clearTimeout(t); ok(v); }, (e) => { clearTimeout(t); no(e); });
  });
}
