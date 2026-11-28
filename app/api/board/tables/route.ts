import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sessionViewer } from "@/lib/sessionAccess";
import { rateLimit } from "@/lib/ratelimit";
import { cleanTables } from "@/lib/tableResults";

// Table scores for group tables (lib/groupBoards.ts), kept with the class results.
//   POST { sessionId, planId, tables: [{ id, name, emoji, score, parts, members }] }  (the teacher; saves every few seconds)
// Reading them back is part of GET /api/live-sessions/results.
export const dynamic = "force-dynamic";
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const b = await req.json().catch(() => null);
  const sessionId = String(b?.sessionId ?? "");
  const v = await sessionViewer(sessionId).catch(() => null);
  if (!v?.host) return bad("Only the teacher can save table scores.", 403);
  if (!rateLimit(`tables:${v.id}`, 40, 60_000)) return bad("Wait a moment and try again.", 429);
  const planId = String(b?.planId ?? "").slice(0, 40);
  const tables = cleanTables(b?.tables);
  if (!planId || !tables.length) return bad("Which tables?");
  const { error } = await supabaseAdmin().from("board_table_scores").upsert(
    tables.map((t) => ({ session_id: sessionId, plan_id: planId, ...t, updated_at: new Date().toISOString() })),
    { onConflict: "session_id,plan_id,group_id" });
  if (error) return /board_table_scores/i.test(error.message) ? bad("Run supabase/migration-table-scores.sql to keep table scores.", 501) : bad(error.message, 500);
  return NextResponse.json({ ok: true });
}
