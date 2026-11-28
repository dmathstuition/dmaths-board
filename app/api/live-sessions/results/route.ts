import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { sessionViewer } from "@/lib/sessionAccess";
import { rateLimit } from "@/lib/ratelimit";
import { askedCount } from "@/lib/classResults";
import { cleanAnswerStrokes, cleanAnswerText, cleanImgs, cleanNote } from "@/lib/answerBoards";
import { classExams } from "@/lib/classExams";
import { classHomework } from "@/lib/classHomework";

// Class results for the teacher (supabase/migration-class-marks.sql):
//   GET    ?id=          → class-work marks + the class's live quizzes and answers + its exams and marks
//   POST   { id, action: "mark", roundId, question, studentId, name, mark, max }
//          { id, action: "unmark", roundId, studentId }
//          { id, action: "note", roundId, studentId, feedback, answer? }   (feedback, kept for the learner)
//   mark and note may carry `feedback` and `answer` ({ text, imgs }) — kept once
//   supabase/migration-class-feedback.sql has been run; without it they're skipped.
//   DELETE ?id=          → delete this class's marks and quiz results
// Only the class's host.
export const dynamic = "force-dynamic";
const MISSING = /live_class_marks/i;
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status });
const clip = (v: unknown, n: number) => String(v ?? "").slice(0, n);
const NEW_COLS = /feedback|answer|null value in column "mark"/i; // before migration-class-feedback.sql
// What they handed in, kept with the mark: typed text, photos, their board, and the tutor's marking on it.
const keptAnswer = (v: any) => (v && typeof v === "object" ? {
  text: cleanAnswerText(v.text), imgs: cleanImgs(v.imgs),
  ...(Array.isArray(v.strokes) && v.strokes.length ? { strokes: cleanAnswerStrokes(v.strokes).slice(-300) } : {}),
  ...(Array.isArray(v.ink) && v.ink.length ? { ink: cleanAnswerStrokes(v.ink).slice(-150) } : {}),
  // The correction the tutor wrote for them (the text, and anything drawn).
  ...(v.fix && typeof v.fix === "object" && (String(v.fix.text ?? "").trim() || (Array.isArray(v.fix.ink) && v.fix.ink.length))
    ? { fix: { text: cleanFixText(v.fix.text), ink: cleanAnswerStrokes(v.fix.ink).slice(-150) } } : {}),
} : null);

const cleanFixText = (t: unknown) => String(t ?? "").replace(/\r/g, "").trim().slice(0, 500);

async function host(id: string) {
  const v = await sessionViewer(id).catch(() => null);
  return v?.host ? v : null;
}

export async function GET(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!(await host(id))) return bad("Only the class's teacher can see the results.", 403);
  const admin = supabaseAdmin();
  const [marksRes, quizRes] = await Promise.all([
    admin.from("live_class_marks").select("round_id, student_id, name, question, mark, max_mark").eq("session_id", id).not("mark", "is", null).limit(5000),
    admin.from("live_quizzes").select("id, title, questions, status, current").eq("session_id", id).order("created_at", { ascending: true }).limit(50),
  ]);
  const ready = !marksRes.error;
  const quizzes = (quizRes.data ?? []).map((q: any) => ({ id: q.id, title: q.title, asked: askedCount(q) })).filter((q) => q.asked > 0);
  let answers: unknown[] = [];
  if (quizzes.length) {
    const { data } = await admin.from("live_quiz_answers").select("quiz_id, student_id, correct, points").in("quiz_id", quizzes.map((q) => q.id)).limit(20000);
    answers = data ?? [];
  }
  const tablesRes = await admin.from("board_table_scores").select("plan_id, group_id, name, emoji, score, parts, members, updated_at").eq("session_id", id).limit(200);
  const [{ exams, entries }, hw] = await Promise.all([
    classExams(id).catch(() => ({ exams: [], entries: [] })),
    classHomework(id).catch(() => ({ homework: [], entries: [] })),
  ]);
  return NextResponse.json({ ready, marks: marksRes.data ?? [], quizzes, answers, exams: exams.map(({ id: examId, title, total }) => ({ id: examId, title, total })), examEntries: entries,
    homework: hw.homework.map(({ id: hid, title, total, dueAt, forIds }) => ({ id: hid, title, total, dueAt, forIds })), hwEntries: hw.entries, tables: tablesRes.error ? [] : tablesRes.data ?? [] }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const id = String(body?.id ?? "");
  const v = await host(id);
  if (!v) return bad("Only the class's teacher can give marks.", 403);
  if (!rateLimit(`marks:${v.id}`, 600, 60_000)) return bad("Slow down a little.", 429);
  const roundId = clip(body?.roundId, 40), studentId = clip(body?.studentId, 60);
  if (!roundId || !studentId) return bad("Which answer?");
  const admin = supabaseAdmin();
  const row = admin.from("live_class_marks");
  const mine = <T,>(q: T) => (q as any).eq("session_id", id).eq("round_id", roundId).eq("student_id", studentId);
  if (body?.action === "unmark") {
    // Keep the row if it carries feedback; otherwise remove it.
    const cleared = await mine(row.update({ mark: null }));
    if (cleared.error && !NEW_COLS.test(cleared.error.message)) return MISSING.test(cleared.error.message) ? bad("missing", 501) : bad(cleared.error.message, 500);
    const gone = cleared.error ? await mine(admin.from("live_class_marks").delete()) : await mine(admin.from("live_class_marks").delete().eq("feedback", ""));
    if (gone.error) return MISSING.test(gone.error.message) ? bad("missing", 501) : bad(gone.error.message, 500);
    return NextResponse.json({ ok: true });
  }
  if (body?.action === "note") {
    const feedback = cleanNote(body?.feedback).trim(), answer = keptAnswer(body?.answer);
    const up = await mine(row.update({ feedback, ...(answer ? { answer } : {}) }).select("round_id"));
    if (up.error) return NEW_COLS.test(up.error.message) ? bad("missing", 501) : MISSING.test(up.error.message) ? bad("missing", 501) : bad(up.error.message, 500);
    if (!up.data?.length && feedback) {
      const { error } = await admin.from("live_class_marks").insert({ session_id: id, round_id: roundId, student_id: studentId, name: clip(body?.name, 60), question: clip(body?.question, 200),
        mark: null, max_mark: Math.max(1, Math.min(100, Math.round(Number(body?.max) || 1))), feedback, answer });
      if (error) return NEW_COLS.test(error.message) || MISSING.test(error.message) ? bad("missing", 501) : bad(error.message, 500);
    }
    return NextResponse.json({ ok: true });
  }
  const max = Math.max(1, Math.min(100, Math.round(Number(body?.max) || 1)));
  const mark = Math.max(0, Math.min(max, Math.round(Number(body?.mark) || 0)));
  const base = {
    session_id: id, round_id: roundId, student_id: studentId, name: clip(body?.name, 60), question: clip(body?.question, 200),
    mark, max_mark: max, marked_at: new Date().toISOString(),
  };
  const answer = keptAnswer(body?.answer);
  const extra = { ...(typeof body?.feedback === "string" ? { feedback: cleanNote(body.feedback).trim() } : {}), ...(answer ? { answer } : {}) };
  let { error } = await admin.from("live_class_marks").upsert({ ...base, ...extra }, { onConflict: "session_id,round_id,student_id" });
  if (error && NEW_COLS.test(error.message)) ({ error } = await admin.from("live_class_marks").upsert(base, { onConflict: "session_id,round_id,student_id" }));
  if (error) return MISSING.test(error.message) ? bad("missing", 501) : bad(error.message, 500);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") ?? "";
  if (!(await host(id))) return bad("Only the class's teacher can delete the results.", 403);
  const admin = supabaseAdmin();
  // Quiz answers go with their quizzes; marks are deleted directly.
  const [m, q] = await Promise.all([
    admin.from("live_class_marks").delete().eq("session_id", id),
    admin.from("live_quizzes").delete().eq("session_id", id),
  ]);
  await admin.from("board_table_scores").delete().eq("session_id", id); // a missing table is fine
  if (q.error) return bad(q.error.message, 500);
  if (m.error && !MISSING.test(m.error.message)) return bad(m.error.message, 500);
  return NextResponse.json({ ok: true });
}
