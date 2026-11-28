"use client";
import type { HostBase } from "@/lib/liveSession";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Confetti from "@/components/ui/Confetti";
import { useLive } from "@/components/live/LiveChannel";
import { CONFIDENCE_LABELS, confidence } from "@/lib/confidence";
import type { QuizView } from "@/lib/liveQuiz";
import { formatCode } from "@/lib/liveSession";
import { ANSWER_STYLE, Leaderboard, Shape, secondsLeft, useCountdown } from "@/components/live/QuizBits";
import { GAME_STEP, GameScene, ModePicker, TeamsPreview } from "@/components/live/QuizGames";
import { Backdrop, Briefing, ChapterBanner, LiveHud, ReadyRow, worldOf } from "@/components/live/QuizWorld";
import { assignTeams, computeGame, isMode, modeInfo, shuffleTeams, type GameMode, type Player, type Scored } from "@/lib/quizGames";
import { useClassScale } from "@/lib/classScale";
import { clockSynced, useServerClock } from "@/lib/serverClock";
import { UK_SETS, UK_STAGE_LABEL, quizQuestions, type UKStage } from "@/lib/ukPrimary";

type SetRow = { id: string; title: string; subject: string; count: number; mine: boolean };
type Person = { id: string; name: string; online: boolean };

// The host's big screen for the live quiz — the part they share with the
// class. Picks a prepared quiz from the library, then runs it like Kahoot:
// lobby with the PIN and names → question with timer → answer chart →
// scoreboard → … → podium.
// After the last answer, how long to wait before the reveal (the confidence check).
const SURE_WAIT_MS = 4000;

export default function QuizHostStage({ sessionId, code, people, base, onActive }: {
  sessionId: string; code: string; people: Person[]; base: HostBase; onActive?: (active: boolean) => void;
}) {
  const [quiz, setQuiz] = useState<QuizView | null>(null);
  const [offset, setOffset] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sets, setSets] = useState<SetRow[] | null>(null);
  const [filter, setFilter] = useState("");
  const [dismissed, setDismissed] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await fetch(`/api/live-quiz?sessionId=${sessionId}`);
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { setErr(j.error ?? "Couldn't load the quiz."); return; }
    setQuiz(j.quiz); if (j.serverNow) setOffset(j.serverNow - Date.now());
  }, [sessionId]);
  // Confidence check: who said sure / not sure, with what they chose (lib/confidence).
  const [sures, setSures] = useState<Record<string, { by: string; name: string; choice: number; sure: boolean }[]>>({});
  const send = useLive({
    "quiz-answered": () => load(),
    "quiz-sure": (p) => {
      if (typeof p?.quiz !== "string" || typeof p?.by !== "string") return;
      const key = `${p.quiz}:${Number(p.idx)}`, e = { by: p.by.slice(0, 60), name: String(p.name ?? "Learner").slice(0, 60), choice: Number(p.choice), sure: !!p.sure };
      setSures((cur) => ({ ...cur, [key]: [...(cur[key] ?? []).filter((x) => x.by !== e.by), e].slice(-500) }));
    },
  });
  useEffect(() => { load(); const id = setInterval(load, 4000); return () => clearInterval(id); }, [load]);
  // A quiz launched from the board's Games panel: show it straight away.
  useEffect(() => { window.addEventListener("live-quiz-launched", load); return () => window.removeEventListener("live-quiz-launched", load); }, [load]);
  useEffect(() => {
    fetch("/api/quiz-sets").then((r) => r.json()).then((j) => setSets(j.sets ?? [])).catch(() => setSets([]));
  }, []);

  const active = !!quiz && quiz.status !== "ended";
  useEffect(() => { onActive?.(active); }, [active, onActive]);

  // ── Game style (lib/quizGames.ts): picked in the lobby, kept on this device for this quiz ──
  type Setup = { quizId: string; mode: GameMode; teams: string[][] };
  const [setup, setSetupState] = useState<Setup | null>(null);
  const storeKey = (id: string) => `dm-quiz-game:${id}`;
  useEffect(() => {
    if (!quiz?.id || setup?.quizId === quiz.id) return;
    let saved: Setup | null = null;
    try { const j = JSON.parse(localStorage.getItem(storeKey(quiz.id)) ?? "null"); if (j && isMode(j.mode) && Array.isArray(j.teams)) saved = { quizId: quiz.id, mode: j.mode, teams: j.teams }; } catch { /* private window */ }
    setSetupState(saved ?? { quizId: quiz.id, mode: "classic", teams: [[], []] });
  }, [quiz?.id, setup?.quizId]);
  const setSetup = (next: Setup) => { setSetupState(next); try { localStorage.setItem(storeKey(next.quizId), JSON.stringify({ mode: next.mode, teams: next.teams })); } catch { /* private window */ } };
  const mode: GameMode = setup && quiz && setup.quizId === quiz.id ? setup.mode : "classic";
  const feed = (quiz as { game?: { round: number; scored: Scored[]; players: Player[] } } | null)?.game;
  // Everyone in the class now, and anyone who has answered (even if they've dropped out since).
  const players = useMemo<Player[]>(() => {
    const out = new Map<string, Player>();
    for (const p of people) if (p.online) out.set(p.id, { id: p.id, name: p.name });
    for (const p of feed?.players ?? []) if (!out.has(p.id)) out.set(p.id, { id: p.id, name: people.find((x) => x.id === p.id)?.name ?? p.name });
    return [...out.values()];
  }, [people, feed?.players]);
  const teams = useMemo(() => assignTeams(players, setup?.teams), [players, setup?.teams]);
  useEffect(() => { // newcomers join a team, and stay on it
    if (!setup || !modeInfo(setup.mode).teams || JSON.stringify(teams) === JSON.stringify(setup.teams)) return;
    setSetup({ ...setup, teams });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teams]);
  const gameArgs = quiz ? { quizId: quiz.id, mode, scored: feed?.scored ?? [], players, teams, total: quiz.total, ended: quiz.status === "ended" } : null;
  const game = useMemo(() => (gameArgs ? computeGame({ ...gameArgs, round: feed?.round ?? 0 }) : null), [JSON.stringify(gameArgs), feed?.round]); // eslint-disable-line react-hooks/exhaustive-deps
  const before = useMemo(() => (gameArgs && (feed?.round ?? 0) > 0 ? computeGame({ ...gameArgs, ended: false, round: (feed?.round ?? 1) - 1 }) : null), [JSON.stringify(gameArgs), feed?.round]); // eslint-disable-line react-hooks/exhaustive-deps
  // Every learner's screen draws the same game: send it, and send it again every few seconds.
  const scale = useClassScale();
  const gameRef = useRef(game); gameRef.current = game;
  const gameSig = game ? JSON.stringify(game) : "";
  // Group tables earn a point for each right answer once its question is revealed (components/live/board/GroupBoards).
  useEffect(() => {
    if (!quiz?.id || !feed) return;
    const revealed = quiz.status === "ended" ? quiz.total : feed.round ?? 0;
    const right = feed.scored.filter((s) => s.correct && s.idx < revealed).map((s) => ({ id: s.id, idx: s.idx }));
    window.dispatchEvent(new CustomEvent("dm-quiz-revealed", { detail: { quizId: quiz.id, right } }));
  }, [quiz?.id, quiz?.status, quiz?.total, feed?.round, feed?.scored?.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!game) return;
    send("quiz-game", { host: true, game });
    if (game.ended) return;
    const t = setInterval(() => send("quiz-game", { host: true, game: gameRef.current }), 4000 * scale);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameSig, send, scale]);

  async function act(body: Record<string, unknown>) {
    setBusy(true);
    const r = await fetch("/api/live-quiz", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setErr(j.error ?? "That didn't work."); return null; }
    setErr(null); setQuiz(j.quiz); send("quiz-changed");
    return j.quiz as QuizView | null;
  }
  const next = () => quiz && act({ action: "next", quizId: quiz.id });

  const q = quiz?.question;
  const clock = useServerClock(); // the same class clock as the learners' phones
  const left = useCountdown(q?.startedAt, q?.seconds ?? 20, clockSynced() ? Math.round((clock() - Date.now()) / 100) * 100 : offset);

  // Like Kahoot: show the results as soon as time runs out or everyone answered.
  // The time check is recomputed from this question's own start (never a
  // leftover 0 from the last one), and the server double-checks it too.
  const autoRevealed = useRef<string>("");
  const allIn = useRef<{ key: string; at: number }>({ key: "", at: 0 });
  useEffect(() => {
    if (!quiz || quiz.status !== "question" || busy || !q?.startedAt) return;
    const key = `${quiz.id}:${quiz.current}`;
    const timeUp = secondsLeft(q.startedAt, q.seconds, offset) === 0;
    const everyone = quiz.roster > 0 && quiz.answered >= quiz.roster;
    // Everyone's in: wait a few seconds so the last ones can still say how sure they are.
    if (everyone && allIn.current.key !== key) allIn.current = { key, at: Date.now() };
    const settled = everyone && Date.now() - allIn.current.at >= SURE_WAIT_MS;
    if ((timeUp || settled) && autoRevealed.current !== key) {
      autoRevealed.current = key;
      // If the server says "not yet" (clocks disagree), try again on the next tick.
      act({ action: "reveal", quizId: quiz.id, auto: true }).then((after) => {
        if (!after || after.status === "question") autoRevealed.current = "";
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, quiz?.answered, quiz?.status, quiz?.current, q?.startedAt]);

  // With a game style, the whole quiz happens inside the game's world (components/live/QuizWorld).
  const world = worldOf(mode);
  const stage = `${world ? "" : "quiz-stage"} relative isolate min-h-[460px] overflow-hidden rounded-[1.75rem] p-5 text-white shadow-[0_30px_60px_-30px_rgba(76,29,149,.8)] sm:p-8`;

  // ── Pick a quiz ──
  if (!quiz || (quiz.status === "ended" && quiz.id === dismissed)) return picker();

  function picker() {
    const shown = (sets ?? []).filter((s) => !filter || `${s.title} ${s.subject}`.toLowerCase().includes(filter.toLowerCase()));
    return (
      <div className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-black uppercase tracking-[.18em] text-violet-700">Live quiz</p>
            <h2 className="mt-1 font-display text-2xl font-black text-ink">Pick a quiz to play</h2>
            <p className="mt-1 text-sm text-ink/60">Quizzes are made ahead of class in your quiz library. Launch one and share this screen.</p>
          </div>
          <Link href={`${base}/quizzes`} className="btn-ghost !min-h-[44px]">Quiz library →</Link>
        </div>
        {sets && sets.length > 4 && (
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search your quizzes" aria-label="Search quizzes" className="field mt-4" />
        )}
        <ul className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {sets === null && [0, 1].map((i) => <li key={i} className="h-20 animate-pulse rounded-2xl bg-ink/5" />)}
          {shown.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line">
              <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-fuchsia-500 text-lg font-black text-white">{s.count}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold text-ink">{s.title}</p>
                <p className="text-xs text-ink/55">{s.count} question{s.count === 1 ? "" : "s"}{s.subject ? ` · ${s.subject}` : ""}{s.mine ? "" : " · shared"}</p>
              </div>
              <button type="button" disabled={busy || !s.count} onClick={() => act({ action: "launch", sessionId, setId: s.id })}
                className="min-h-[44px] rounded-xl bg-violet-600 px-4 text-sm font-black text-white transition hover:bg-violet-700 disabled:opacity-40">Launch</button>
            </li>
          ))}
        </ul>
        {sets?.length === 0 && (
          <div className="mt-2 rounded-2xl bg-violet-50 p-5 text-center">
            <p className="font-bold text-ink">No quizzes yet</p>
            <p className="mt-1 text-sm text-ink/60">Make one before class — type questions, pull from the question bank or let the A.I draft them.</p>
            <Link href={`${base}/quizzes?new=1`} className="btn-gold mt-3 inline-flex !min-h-[44px]">Create a quiz</Link>
          </div>
        )}
        <ReadyMade busy={busy} onLaunch={(title, questions) => act({ action: "launch", sessionId, title, questions })} />
        {quiz?.status === "ended" && <p className="mt-4 text-sm text-ink/55">Last quiz: {quiz.title}</p>}
        {err && <p className="mt-3 text-sm font-semibold text-red-600" role="alert">{err}</p>}
      </div>
    );
  }

  const here = people.filter((p) => p.online);
  const counts = q?.counts ?? [];
  const max = Math.max(1, ...counts);

  return (
    <div className={stage}>
      <Backdrop mode={mode} />
      {/* Top strip: PIN always visible for latecomers */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-bold text-white/80">
        <span className="truncate">{quiz.title}{mode !== "classic" && <span className="ml-2 rounded-full bg-amber-300 px-2.5 py-0.5 text-xs font-black text-[#3b2600]">{modeInfo(mode).emoji} {modeInfo(mode).name}</span>}</span>
        <span className="flex items-center gap-2">
          {quiz.status !== "lobby" && quiz.status !== "ended" && <span className="rounded-full bg-white/15 px-3 py-1">{quiz.current + 1} / {quiz.total}</span>}
          <span className="rounded-full bg-white px-3 py-1 font-black text-violet-800">PIN {formatCode(code)}</span>
        </span>
      </div>

      {quiz.status === "lobby" && (
        <div className="mt-6 text-center">
          <p className="text-sm font-bold uppercase tracking-[.2em] text-white/70">Join on your portal → Interactive class</p>
          <p className="quiz-pop mt-2 font-display text-6xl font-black tracking-wider sm:text-7xl">{formatCode(code)}</p>
          <p className="mt-4 text-lg font-bold">{here.length} player{here.length === 1 ? "" : "s"} ready</p>
          <ul className="mx-auto mt-4 flex max-w-3xl flex-wrap justify-center gap-2">
            {here.map((p, i) => <li key={p.id} className="quiz-pop rounded-xl bg-white/15 px-4 py-2 text-lg font-black" style={{ animationDelay: `${i * 40}ms` }}>{p.name}</li>)}
            {!here.length && <li className="quiz-bob text-white/60">Waiting for learners to join…</li>}
          </ul>
          {setup && <ModePicker mode={mode} onPick={(m) => setSetup({ ...setup, mode: m })} />}
          <Briefing mode={mode} />
          {game && modeInfo(mode).teams && <TeamsPreview teams={game.teams} onShuffle={() => setSetup({ ...setup!, teams: shuffleTeams(players) })} />}
        </div>
      )}

      {quiz.status === "question" && q && (
        <div className="mt-5">
          {world && <div className="mb-3"><ChapterBanner mode={mode} idx={quiz.current} total={quiz.total} /></div>}
          <div className={`quiz-pop rounded-2xl bg-white px-5 py-6 text-center text-ink shadow-xl ${world ? "border-t-8" : ""}`} style={world ? { borderColor: world.ribbon } : undefined}>
            <p className="font-display text-2xl font-black leading-snug sm:text-3xl">{q.q}</p>
          </div>
          <div className="my-5 flex items-center justify-between">
            <span className={`flex h-20 w-20 items-center justify-center rounded-full text-3xl font-black ${left <= 5 ? "bg-red-500" : "bg-violet-500"} ring-4 ring-white/30`} style={world && left > 5 ? { background: world.ribbon } : undefined} aria-label={`${left} seconds left`}>{left}</span>
            <span className="text-right"><span className="block font-display text-4xl font-black">{quiz.answered}</span><span className="text-sm font-bold text-white/70">answer{quiz.answered === 1 ? "" : "s"}{quiz.roster ? ` of ${quiz.roster}` : ""}</span></span>
          </div>
          {world && <div className="-mt-2 mb-4"><ReadyRow mode={mode} answered={quiz.answered} roster={quiz.roster} /></div>}
          <div className="grid gap-3 sm:grid-cols-2">
            {q.options.map((o, k) => (
              <div key={k} className="qw-btn quiz-rise flex min-h-[72px] items-center gap-3 rounded-2xl px-4 py-3 text-lg font-black" style={{ background: ANSWER_STYLE[k].color, animationDelay: `${k * 70}ms` }}>
                <Shape i={k} className="h-8 w-8 flex-shrink-0" /><span>{o}</span>
              </div>
            ))}
          </div>
          {world && <div className="mt-4"><LiveHud g={game} /></div>}
        </div>
      )}

      {quiz.status === "reveal" && q && (
        <div className="mt-5">
          <p className="rounded-2xl bg-white px-5 py-4 text-center font-display text-xl font-black text-ink">{q.q}</p>
          {/* Answer chart */}
          <div className="mx-auto mt-6 flex h-48 max-w-xl items-end justify-center gap-4">
            {q.options.map((_, k) => (
              <div key={k} className="flex w-20 flex-col items-center gap-1">
                <span className="text-xl font-black">{counts[k] ?? 0}{q.answer === k ? " ✓" : ""}</span>
                <div className="quiz-grow w-full rounded-t-xl" style={{ height: `${Math.max(6, ((counts[k] ?? 0) / max) * 140)}px`, background: ANSWER_STYLE[k].color, opacity: q.answer === k ? 1 : 0.45 }} />
                <span className="flex h-8 w-full items-center justify-center rounded-b-xl" style={{ background: ANSWER_STYLE[k].color, opacity: q.answer === k ? 1 : 0.45 }}><Shape i={k} className="h-5 w-5" /></span>
              </div>
            ))}
          </div>
          <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
            {q.options.map((o, k) => (
              <div key={k} className={`flex items-center gap-3 rounded-2xl px-4 py-3 font-black ${q.answer === k ? "" : "opacity-40"}`} style={{ background: ANSWER_STYLE[k].color }}>
                <Shape i={k} className="h-6 w-6" /><span className="flex-1">{o}</span>{q.answer === k && <span aria-label="correct">✓</span>}
              </div>
            ))}
          </div>
          <ConfidencePanel entries={(sures[`${quiz.id}:${quiz.current}`] ?? []).map((e) => ({ ...e, right: e.choice === q.answer }))} />
        </div>
      )}

      {quiz.status === "leaderboard" && mode === "classic" && (
        <div className="mx-auto mt-6 max-w-2xl">
          <p className="mb-4 text-center font-display text-4xl font-black">Scoreboard</p>
          <Leaderboard rows={quiz.leaderboard.slice(0, 5)} big />
        </div>
      )}
      {quiz.status === "leaderboard" && mode !== "classic" && game && (
        <div className="mx-auto mt-5 max-w-3xl">
          <p className="mb-3 text-center font-display text-3xl font-black">{modeInfo(mode).emoji} {modeInfo(mode).name}</p>
          <GameScene key={`${quiz.id}-${mode}`} g={game} from={before} big sound />
          {(mode === "tug" || mode === "battle" || mode === "boss") && <div className="mx-auto mt-4 max-w-xl"><p className="mb-1.5 text-sm font-black text-white/70">Top scorers</p><Leaderboard rows={quiz.leaderboard.slice(0, 3)} /></div>}
        </div>
      )}

      {quiz.status === "ended" && mode !== "classic" && game && <div className="mx-auto mt-4 max-w-3xl"><GameScene key={`end-${quiz.id}`} g={game} big sound /></div>}
      {quiz.status === "ended" && <Podium rows={quiz.leaderboard} title={quiz.title} />}

      {err && <p className="mt-4 rounded-xl bg-red-500/20 px-3 py-2 text-sm font-bold" role="alert">{err}</p>}

      {/* Host controls */}
      <div className="mt-6 flex flex-wrap items-center gap-2">
        {quiz.status === "lobby" && <button type="button" disabled={busy} onClick={next} className="min-h-[52px] rounded-2xl bg-white px-8 text-lg font-black text-violet-800 shadow-lg">▶ Start</button>}
        {quiz.status === "question" && <button type="button" disabled={busy} onClick={() => act({ action: "reveal", quizId: quiz.id })} className="min-h-[48px] rounded-2xl bg-white/15 px-6 font-black hover:bg-white/25">Skip timer</button>}
        {(quiz.status === "reveal" || quiz.status === "leaderboard") && (
          <button type="button" disabled={busy} onClick={next} className="min-h-[52px] rounded-2xl bg-white px-8 text-lg font-black text-violet-800 shadow-lg">
            {quiz.status === "reveal" ? (quiz.current + 1 >= quiz.total ? "Podium 🏆" : GAME_STEP[mode]) : "Next question →"}
          </button>
        )}
        {quiz.status === "ended" && <button type="button" onClick={() => setDismissed(quiz.id)} className="min-h-[48px] rounded-2xl bg-white px-6 font-black text-violet-800">Play another quiz</button>}
        {quiz.status !== "ended" && (
          <button type="button" disabled={busy} onClick={() => { if (confirm("End the quiz now? Scores so far will be shown on the podium.")) act({ action: "end", quizId: quiz.id }); }}
            className="ml-auto min-h-[44px] rounded-xl px-4 text-sm font-bold text-white/70 hover:bg-white/10">End quiz</button>
        )}
      </div>
    </div>
  );
}

export function Podium({ rows, title, me }: { rows: { name: string; points: number }[]; title: string; me?: string }) {
  const [first, second, third] = rows;
  const col = (r: { name: string; points: number } | undefined, place: number, h: string, delay: number) => (
    <div className="flex w-1/3 max-w-[180px] flex-col items-center">
      {r && <p className={`quiz-pop mb-2 max-w-full truncate px-1 text-center font-black ${place === 1 ? "text-lg sm:text-2xl" : "text-base sm:text-lg"} ${r.name === me ? "text-amber-300" : ""}`} style={{ animationDelay: `${delay + 300}ms` }}>{r.name}</p>}
      {r && <p className="mb-1 font-mono text-sm font-bold text-white/80">{r.points}</p>}
      <div className={`quiz-grow flex w-full items-start justify-center rounded-t-2xl pt-3 font-display text-4xl font-black ${place === 1 ? "bg-amber-400 text-[#3b2600]" : place === 2 ? "bg-slate-200 text-slate-700" : "bg-orange-400 text-[#3b1800]"}`} style={{ height: h, animationDelay: `${delay}ms` }}>
        {r ? place : ""}
      </div>
    </div>
  );
  return (
    <div className="relative mt-4 text-center">
      <Confetti fire pieces={90} />
      <p className="font-display text-3xl font-black">🏆 {title}</p>
      <div className="mx-auto mt-6 flex max-w-xl items-end justify-center gap-2">
        {col(second, 2, "120px", 300)}
        {col(first, 1, "170px", 600)}
        {col(third, 3, "90px", 0)}
      </div>
      {rows.length > 3 && (
        <ol className="mx-auto mt-5 max-w-md space-y-1 text-left">
          {rows.slice(3, 10).map((r, i) => (
            <li key={`${r.name}-${i}`} className={`flex justify-between rounded-lg bg-white/10 px-3 py-1.5 text-sm font-bold ${r.name === me ? "ring-2 ring-amber-300" : ""}`}><span>{i + 4}. {r.name}</span><span className="font-mono">{r.points}</span></li>
          ))}
        </ol>
      )}
    </div>
  );
}

// Ready-made quizzes for early years and primary (England curriculum), launched
// in one click — nothing to prepare.
function ReadyMade({ busy, onLaunch }: { busy: boolean; onLaunch: (title: string, questions: ReturnType<typeof quizQuestions>) => void }) {
  const [stage, setStage] = useState<UKStage>("ks1");
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-6 rounded-2xl bg-violet-50/70 p-4 ring-1 ring-violet-100">
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex w-full items-center justify-between gap-3 text-left">
        <span>
          <span className="block font-black text-ink">Ready-made quizzes</span>
          <span className="block text-xs text-ink/60">{UK_SETS.length} quizzes: Reception to Year 6 (England curriculum) and SSS · WAEC. Launch one with no preparation.</span>
        </span>
        <span className="text-xl text-violet-700" aria-hidden>{open ? "−" : "+"}</span>
      </button>
      {open && (
        <>
          <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Age">
            {(Object.keys(UK_STAGE_LABEL) as UKStage[]).map((k) => (
              <button key={k} type="button" role="radio" aria-checked={stage === k} onClick={() => setStage(k)}
                className={`min-h-[36px] rounded-full px-3 text-xs font-black ${stage === k ? "bg-violet-600 text-white" : "bg-white text-ink/70 ring-1 ring-line"}`}>{UK_STAGE_LABEL[k]}</button>
            ))}
          </div>
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {UK_SETS.filter((s) => s.stage === stage).map((s) => (
              <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-white p-3 ring-1 ring-line">
                <span className="text-2xl" aria-hidden>{s.emoji}</span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold text-ink">{s.title}</p>
                  <p className="text-xs text-ink/55">{s.year} · {s.subject} · {s.questions.length} questions</p>
                </div>
                <button type="button" disabled={busy} onClick={() => onLaunch(`${s.title} (${s.year})`, quizQuestions(s))}
                  className="min-h-[44px] rounded-xl bg-violet-600 px-4 text-sm font-black text-white transition hover:bg-violet-700 disabled:opacity-40">Launch</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

// How sure they were, against whether they were right (only for learners who said).
function ConfidencePanel({ entries }: { entries: { by: string; name: string; right: boolean; sure: boolean }[] }) {
  const c = confidence(entries);
  const nameOf = (id: string) => entries.find((e) => e.by === id)?.name ?? "Learner";
  if (!c.total) return null;
  return (
    <section aria-label="Confidence check" className="mt-5 rounded-2xl bg-white/10 p-4">
      <p className="text-sm font-black">How sure they were <span className="font-bold text-white/60">· {c.total} said</span></p>
      <div className="mt-2 grid gap-2 sm:grid-cols-4">
        {(Object.keys(CONFIDENCE_LABELS) as (keyof typeof CONFIDENCE_LABELS)[]).map((k) => (
          <div key={k} className={`rounded-xl p-3 ${k === "misconception" && c[k].length ? "bg-amber-400 text-ink" : "bg-white/10"}`}>
            <p className="text-2xl font-black">{CONFIDENCE_LABELS[k].icon} {c[k].length}</p>
            <p className="text-sm font-black">{CONFIDENCE_LABELS[k].title}</p>
            <p className={`text-[11px] font-bold ${k === "misconception" && c[k].length ? "text-ink/70" : "text-white/60"}`}>{CONFIDENCE_LABELS[k].hint}</p>
            {(k === "misconception" || k === "lucky") && c[k].length > 0 && <p className="mt-1 text-xs font-bold">{c[k].map(nameOf).join(", ")}</p>}
          </div>
        ))}
      </div>
    </section>
  );
}
