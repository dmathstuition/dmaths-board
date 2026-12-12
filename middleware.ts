import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { isRetryableAuthError, withTimeout } from "@/lib/authRetry";

// While Supabase isn't answering, signed-in teachers must not be sent to the
// sign-in page (that looked like everyone being logged out mid-class): show a
// page that keeps retrying by itself instead.
const busyPage = () => new NextResponse(
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="6"><title>Reconnecting… · D-Maths Board</title></head>`
  + `<body style="margin:0;min-height:100vh;display:grid;place-items:center;font-family:system-ui,sans-serif;background:#F2FAF9;color:#0B2A33">`
  + `<main style="max-width:28rem;padding:2rem;text-align:center"><p style="font-size:1.5rem;font-weight:800;margin:0">⏳ Reconnecting…</p>`
  + `<p style="color:#475569">The server is slow to answer right now. This page tries again every few seconds — you don't need to sign in again.</p></main></body></html>`,
  { status: 503, headers: { "content-type": "text/html; charset=utf-8", "retry-after": "6", "cache-control": "no-store" } },
);

// Server-side route protection for D-Maths Board.
// - /app is for board teachers and admins; /admin is for admins only.
// - An account with two-factor turned on must finish it before using any page or API.
export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  let res = NextResponse.next({ request: { headers: req.headers } });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (all) => {
          all.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: { headers: req.headers } });
          all.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    },
  );

  if (path.startsWith("/api")) {
    // The cron route checks its own secret and is called without a session.
    if (path.startsWith("/api/cron/")) return res;
    // If the auth server is slow, let the API route answer (it reports "busy" itself) rather than hang here.
    const aal = await withTimeout(supabase.auth.mfa.getAuthenticatorAssuranceLevel(), 6000).then((r) => r.data).catch(() => null);
    if (aal?.currentLevel === "aal1" && aal?.nextLevel === "aal2") {
      return NextResponse.json({ error: "Two-factor verification required. Please sign in again." }, { status: 403 });
    }
    return res;
  }

  let user: { id: string } | null = null;
  try {
    const r = await withTimeout(supabase.auth.getUser(), 8000);
    if (r.error && isRetryableAuthError(r.error)) return busyPage();
    user = r.data.user;
  } catch { return busyPage(); }
  if (!user) return NextResponse.redirect(new URL("/login", req.url));

  const { data: aal } = await withTimeout(supabase.auth.mfa.getAuthenticatorAssuranceLevel(), 6000).catch(() => ({ data: null }));
  if (aal?.currentLevel === "aal1" && aal?.nextLevel === "aal2") {
    return NextResponse.redirect(new URL("/login?mfa=1", req.url));
  }

  const isPrefetch = req.headers.get("next-router-prefetch") === "1" || req.headers.get("purpose") === "prefetch";
  if (!isPrefetch) {
    const pr = await withTimeout(supabase.from("profiles").select("role").eq("id", user.id).single(), 8000).catch(() => null);
    if (!pr || (pr.error && pr.error.code !== "PGRST116")) return busyPage(); // the database didn't answer: retry, don't sign them out
    const role = pr.data?.role;
    if (path.startsWith("/admin") && role !== "admin") return NextResponse.redirect(new URL("/app", req.url));
    if (path.startsWith("/app") && role !== "board_teacher" && role !== "admin") return NextResponse.redirect(new URL("/login", req.url));
  }

  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0");
  res.headers.set("Pragma", "no-cache");
  return res;
}

export const config = { matcher: ["/app", "/app/:path*", "/admin/:path*", "/api/:path*"] };
