import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sessionViewer } from "@/lib/sessionAccess";
import { limit } from "@/lib/ratelimit";
import { siteBaseUrl } from "@/lib/siteUrl";
import { cleanCovered, cleanHomework } from "@/lib/classReport";
import { signReport } from "@/lib/classReportLink";

// Class reports (the class's teacher only):
//   POST { id, action: "links", studentIds, covered, homework } → { links: { learnerId: url } }
export const dynamic = "force-dynamic";
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const linkFor = (s: string, g: string, c: string, h: string) => `${siteBaseUrl()}/report?t=${signReport({ s, g, c, h })}`;

async function host(id: string) {
  const v = await sessionViewer(id).catch(() => null);
  return v?.host ? v : null;
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const id = String(body?.id ?? "");
  const v = await host(id);
  if (!v) return bad("Only the class's teacher can send reports.", 403);
  const action = String(body?.action ?? "");
  const covered = cleanCovered(body?.covered), homework = cleanHomework(body?.homework);

  if (action === "links") {
    const ids = (Array.isArray(body?.studentIds) ? body.studentIds : []).map((x: unknown) => String(x).slice(0, 60)).filter(Boolean).slice(0, 300);
    const links: Record<string, string> = {};
    for (const g of ids) links[g] = linkFor(id, g, covered, homework);
    return NextResponse.json({ links });
  }

  return bad("Unknown action.");
}
