// SERVER ONLY — service role bypasses RLS. Never import in a client component.
import { createClient } from "@supabase/supabase-js";

// A database call that hasn't answered in 12 s gives up (the route then says "busy"
// and the screen retries). Without this, one stuck query held a server for up to
// 5 minutes while the phones kept asking, and the whole class backed up behind it.
// Uploads and downloads (storage) keep their own, longer time.
export const DB_TIMEOUT_MS = 12_000;
export const timedFetch: typeof fetch = (input, init) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (init?.signal || !/\/(rest|auth)\/v1\//.test(url)) return fetch(input, init);
  return fetch(input, { ...init, signal: AbortSignal.timeout(DB_TIMEOUT_MS) });
};

export function supabaseAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false }, global: { fetch: timedFetch } }
  );
}
