"use client";
import { useClassScale } from "@/lib/classScale";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLive } from "@/components/live/LiveChannel";
import { BoardIcon } from "@/components/live/board/BoardIcons";
import GamePlayer from "@/components/games/GamePlayer";
import { CLASS_GAMES, STAGE_LABEL, findGame, subjectOf, type ClassGame, type GameSubject, type Stage } from "@/lib/games/catalog";
import type { Difficulty } from "@/lib/games/generators";
import { UK_SETS, UK_STAGE_LABEL, findUKSet, gameItems, quizQuestions, type UKSet, type UKStage, type UKSubject } from "@/lib/ukPrimary";
import GameWatch from "@/components/live/board/GameWatch";
import { addToFeed, cleanSnap, isStale, type Live, type LiveSnap, type RoundRow } from "@/lib/games/watch";
import { playableAsFormat, quizFromSkill } from "@/lib/games/source";
import { useKeptState, type KeepStore } from "@/lib/keptState";

// Games and ready-made quizzes on the board, for early years and primary
// (following the England curriculum — lib/ukPrimary). The teacher can:
//   • play a game on the board for the whole class (share the screen / project it);
//   • send it to every learner's phone ("Let learners play");
//   • launch a ready-made quiz as a live quiz (Kahoot-style).
//
// Message: "game-open" (teacher → all, signed): { game } or { game: null },
// re-sent every few seconds while open so late joiners catch up.

const SUBJECT_COLORS: Record<UKSubject, [string, string]> = {
  Maths: ["#2563EB", "#7C3AED"], English: ["#DB2777", "#F97316"], Science: ["#059669", "#0EA5E9"],
};
export function ukGame(s: UKSet): ClassGame {
  return {
    id: `uk-${s.id}`, title: s.title, emoji: s.emoji, kind: "choice", skill: "mixed", seconds: 90,
    colors: SUBJECT_COLORS[s.subject], band: `${s.year} · ${s.subject}`, stage: s.stage === "sss" ? "senior" : "primary",
    subject: s.subject.toLowerCase() as GameSubject,
    tagline: `${s.year} ${s.subject.toLowerCase()} — ${s.topic}.`,
    howTo: "Tap the right answer (or press 1–4). Questions come round again, so learn from any you miss.",
  };
}
// Quick arcade games, from primary to A-Level (any difficulty), grouped by stage.
// Ages on the filter: the curriculum stages, plus secondary (JSS / KS3, SSS / KS4+).
type Age = UKStage | "all" | "junior" | "senior";
const AGE_LABEL: Record<"junior" | "senior", string> = { junior: "Secondary · JSS / KS3", senior: "Upper secondary · SSS / KS4 / A-Level" };
const ARCADE_STAGES: Record<Age, Stage[]> = { all: ["primary", "junior", "senior"], eyfs: [], ks1: ["primary"], ks2: ["primary"], sss: ["senior"], junior: ["junior"], senior: ["senior"] };
const GROUP_LABEL: Record<Stage, string> = { primary: "Primary", junior: STAGE_LABEL.junior, senior: `${STAGE_LABEL.senior} & A-Level` };

// What's being played: a curriculum set, or an arcade game at a difficulty.
type Pick = { kind: "uk"; id: string } | { kind: "arcade"; id: string; difficulty: Difficulty };
const pickKey = (p: Pick) => (p.kind === "uk" ? `uk:${p.id}` : `arcade:${p.id}:${p.difficulty}`);
function parsePick(v: unknown): Pick | null {
  const [kind, id, d] = String(v ?? "").split(":");
  if (kind === "uk" && findUKSet(id)) return { kind, id };
  if (kind === "arcade" && findGame(id) && (d === "easy" || d === "medium" || d === "hard")) return { kind, id, difficulty: d };
  return null;
}
// A learner's game tells the teacher how it's going (lib/games/watch): a small
// snapshot every few seconds — and the question on screen, every second or so,
// only while the teacher is watching this learner.
type Reporter = { id: string; name: string; watched: () => boolean; scale: number };
function useReporter(pick: Pick, rep: Reporter | undefined) {
  const send = useLive();
  const snap = useRef<LiveSnap | null>(null), sent = useRef({ at: 0, key: "", phase: "" });
  const r = useRef(rep); r.current = rep;
  const game = pickKey(pick);
  useEffect(() => {
    if (!rep) return;
    const t = setInterval(() => {
      const s = snap.current, c = r.current;
      if (!s || !c) return;
      const now = Date.now(), watched = c.watched();
      const body = watched ? s : { ...s, now: undefined, last: undefined };
      const key = JSON.stringify([body.phase, body.score, body.correct, body.attempts, body.streak, body.now?.prompt, body.last?.n]);
      const every = (watched ? 1300 : 5000 * c.scale), changed = key !== sent.current.key, phaseNew = s.phase !== sent.current.phase;
      if (!(phaseNew && now - sent.current.at > 700) && !(changed && now - sent.current.at >= every) && now - sent.current.at < 8000) return;
      sent.current = { at: now, key, phase: s.phase };
      send("game-live", { by: c.id, name: c.name, game, ...body });
    }, 700);
    return () => clearInterval(t);
  }, [!!rep, game, send]); // eslint-disable-line react-hooks/exhaustive-deps
  return (s: LiveSnap) => { snap.current = s; };
}
function Player({ pick, onExit, exitLabel, sessionId, reporter }: { pick: Pick; onExit: () => void; exitLabel: string; sessionId?: string; reporter?: Reporter }) {
  const onLive = useReporter(pick, pick.kind === "arcade" ? reporter : undefined);
  const sendEarn = useLive();
  // A learner's arcade round counts for their stars on the class leaderboard.
  const onRound = sessionId && pick.kind === "arcade" ? (r: { score: number; correct: number; attempts: number }) => {
    fetch("/api/board/stars", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ sessionId, gameId: pick.id, difficulty: pick.difficulty, ...r }) }).catch(() => {});
    // …and it earns points for their group table (components/live/board/GroupBoards).
    if (reporter) sendEarn("table-earn", { kind: "game", by: reporter.id, round: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, correct: r.correct });
  } : undefined;
  if (pick.kind === "uk") {
    const s = findUKSet(pick.id)!;
    return <GamePlayer key={pickKey(pick)} game={ukGame(s)} items={gameItems(s)} difficulty="medium" mode="preview" backHref="#" backLabel={exitLabel} onExit={onExit} />;
  }
  return <GamePlayer key={pickKey(pick)} game={findGame(pick.id)!} difficulty={pick.difficulty} mode="preview" backHref="#" backLabel={exitLabel} onExit={onExit} onRound={onRound} onLive={reporter ? onLive : undefined} />;
}
const QUIZ_SKILLS = (() => {
  const seen = new Map<string, { skill: string; label: string; stage: Stage }>();
  for (const g of CLASS_GAMES) if (!g.sort && g.skill !== "mixed" && playableAsFormat(g.skill) && !seen.has(g.skill)) seen.set(g.skill, { skill: g.skill, label: g.title.replace(/ (Blitz|Rush|Dash|Run|Sprint|Quest)$/i, ""), stage: g.stage });
  return [...seen.values()];
})();
const titleOf = (p: Pick) => (p.kind === "uk" ? findUKSet(p.id)?.title : findGame(p.id)?.title) ?? "Game";

export default function GamesPanel({ host, open, onOpen, onClose, live, onLaunchQuiz, keep, sessionId, myId, myName, people = [] }: {
  host: boolean; open: boolean; onOpen: () => void; onClose: () => void;
  sessionId?: string; // learners' game rounds earn stars in this class
  myId?: string; myName?: string; people?: { id: string; name: string }[];
  live: boolean; // in a class (not preparing a lesson)
  onLaunchQuiz?: (title: string, questions: ReturnType<typeof quizQuestions>) => Promise<string | null>; // null = launched
  keep?: KeepStore;
}) {
  const [tab, setTab] = useKeptState<"games" | "quizzes">(keep, "games:tab", "games");
  const [stage, setStage] = useKeptState<Age>(keep, "games:stage", "all");
  const [subject, setSubject] = useKeptState<UKSubject | "all">(keep, "games:subject", "all");
  const [playing, setPlaying] = useKeptState<string | null>(keep, "games:playing", null); // teacher: pickKey
  const [shared, setShared] = useKeptState(keep, "games:shared", false);
  const [theirs, setTheirs] = useKeptState<string | null>(keep, "games:theirs", null);  // learner
  const [hidden, setHidden] = useKeptState(keep, "games:hidden", false);
  const [difficulty, setDifficulty] = useKeptState<Difficulty>(keep, "games:difficulty", "easy");
  const [note, setNote] = useState<string | null>(null);
  const [launching, setLaunching] = useState<string | null>(null);
  // "Quiz from any skill": a fresh live quiz made on the spot, no A.I. needed.
  const [qSkill, setQSkill] = useState("multiplication");
  const [qCount, setQCount] = useState(8);
  const [qSecs, setQSecs] = useState(20);

  const [lives, setLives] = useState<Record<string, Live>>({});
  const [watching, setWatching] = useState<string | null>(null);   // teacher: whose game is open
  const [watchOn, setWatchOn] = useState(false);                    // teacher: the learners panel
  const [rounds, setRounds] = useState<RoundRow[] | null>(null);
  const [roundsErr, setRoundsErr] = useState<string | null>(null);
  const watchedRef = useRef<string | null>(null);                    // learner: who the teacher is watching
  const send = useLive({
    "game-live": (p) => {
      if (!host) return;
      const snap = cleanSnap(p), by = String(p?.by ?? "").slice(0, 64);
      if (!snap || !by) return;
      const game = String(p?.game ?? "").slice(0, 80), name = String(p?.name ?? "Learner").slice(0, 60);
      setLives((m) => {
        const prev = m[by];
        const feed = addToFeed(prev && prev.game === game ? prev.feed : [], snap.last);
        return { ...m, [by]: { ...snap, by, name, game, at: Date.now(), feed } };
      });
    },
    "game-watch": (p) => { if (!host && p?.host) watchedRef.current = p.by ? String(p.by) : null; },
    "game-open": (p) => {
      if (host || !p?.host) return;
      const g = parsePick(p.game) ? String(p.game) : null;
      if (g && g !== theirs) setHidden(false);
      setTheirs(g);
    },
  });
  const scale = useClassScale(); // big classes: repeat less (lib/classScale)
  const scaleRef = useRef(scale); scaleRef.current = scale;
  useEffect(() => {
    if (!host || !live) return;
    const tell = () => send("game-open", { host: true, game: shared ? playing : null });
    tell();
    if (!shared) return;
    const t = setInterval(tell, 4000 * scale);
    return () => clearInterval(t);
  }, [host, live, shared, playing, send, scale]);

  useEffect(() => {
    if (!host || !live || !shared) return;
    const tell = () => send("game-watch", { host: true, by: watching });
    tell();
    const t = setInterval(tell, 6000 * scale);
    return () => clearInterval(t);
  }, [host, live, shared, watching, send, scale]);
  async function loadRounds() {
    if (!sessionId) return;
    try {
      const r = await fetch(`/api/board/stars?sessionId=${encodeURIComponent(sessionId)}&rounds=1`, { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) { setRoundsErr(j.error ?? "Couldn't load the scores."); return; }
      setRoundsErr(null); setRounds(j.rounds ?? []);
    } catch { setRoundsErr("Couldn't load the scores."); }
  }
  const here = useMemo(() => Object.values(lives).filter((l) => l.game === playing && l.phase !== "over" && !isStale(l)).length, [lives, playing]);
  const liveHere = useMemo(() => Object.fromEntries(Object.entries(lives).filter(([, l]) => l.game === playing)), [lives, playing]);
  useEffect(() => { if (watchOn && watching) void loadRounds(); }, [watchOn, watching]); // eslint-disable-line react-hooks/exhaustive-deps

  // Esc hides the panel (and never reaches the board behind it).
  const showing = host ? open : !!theirs && !hidden;
  useEffect(() => {
    if (!showing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation(); e.preventDefault();
      if (host) onClose(); else setHidden(true);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [showing, host, onClose, setHidden]);

  const sets = useMemo(() => UK_SETS.filter((s) => (stage === "all" || s.stage === stage || (stage === "senior" && s.stage === "sss")) && (subject === "all" || s.subject === subject)), [stage, subject]);
  const arcade = useMemo(() => ARCADE_STAGES[stage].map((st) => ({
    stage: st, games: CLASS_GAMES.filter((g) => g.stage === st && (subject === "all" || subjectOf(g) === subject.toLowerCase())),
  })).filter((grp) => grp.games.length), [stage, subject]);

  // ── Learner: the game the teacher sent ──
  if (!host) {
    const pick = parsePick(theirs);
    if (!pick) return null;
    if (hidden) {
      return (
        <button type="button" onClick={() => setHidden(false)} className="fixed left-1/2 top-2 z-[96] flex max-w-[90vw] -translate-x-1/2 items-center gap-2 rounded-full bg-[#0A4F52] px-4 py-2.5 text-sm font-black text-white shadow-2xl ring-1 ring-white/20">
          <BoardIcon name="game" /> <span className="truncate">Play {titleOf(pick)}</span>
        </button>
      );
    }
    return (
      <div role="dialog" aria-label={`Game: ${titleOf(pick)}`} data-board-overlay className="fixed inset-0 z-[96] overflow-y-auto overscroll-contain bg-[#0A3B3E]">
        <Player pick={pick} onExit={() => setHidden(true)} exitLabel="Back to the class board" sessionId={live ? sessionId : undefined}
          reporter={live && myId ? { id: myId, name: myName ?? "Learner", watched: () => watchedRef.current === myId, scale } : undefined} />
      </div>
    );
  }

  // ── Teacher ──
  const current = parsePick(playing);
  function end() { setPlaying(null); setShared(false); onClose(); }
  if (!open) {
    if (!current) return null;
    return (
      <div className="fixed left-1/2 top-2 z-[95] flex max-w-[92vw] -translate-x-1/2 items-center gap-1 rounded-full bg-[#0A4F52] p-1 text-white shadow-2xl ring-1 ring-white/20">
        <button type="button" onClick={onOpen} className="flex min-h-[40px] min-w-0 items-center gap-2 rounded-full px-3 text-sm font-black hover:bg-white/10">
          <BoardIcon name="game" /> <span className="truncate">{titleOf(current)}{shared ? " · learners playing" : ""}</span>
        </button>
        <button type="button" onClick={end} aria-label="End the game" title="End the game"
          className="flex h-10 shrink-0 items-center gap-1 rounded-full bg-white/10 px-3 text-xs font-black hover:bg-red-500/80"><BoardIcon name="close" className="h-4 w-4" /> End</button>
      </div>
    );
  }

  const chip = (on: boolean) => `min-h-[36px] shrink-0 rounded-full px-3 text-xs font-black transition ${on ? "bg-white text-[#0A3B3E]" : "bg-white/10 text-white/80 hover:bg-white/15"}`;
  const btn = "flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-xs font-black disabled:opacity-50";
  async function launch(s: UKSet) {
    if (!onLaunchQuiz) return;
    setLaunching(s.id); setNote(null);
    const err = await onLaunchQuiz(`${s.title} (${s.year})`, quizQuestions(s));
    setLaunching(null);
    if (err) setNote(err); else onClose();
  }
  async function launchSkill() {
    if (!onLaunchQuiz) return;
    setLaunching("skill"); setNote(null);
    const label = QUIZ_SKILLS.find((x) => x.skill === qSkill)?.label ?? qSkill;
    const err = await onLaunchQuiz(`${label} quiz (${difficulty})`, quizFromSkill(qSkill, difficulty, qCount, qSecs));
    setLaunching(null);
    if (err) setNote(err); else onClose();
  }
  return (
    <div role="dialog" aria-modal="true" aria-label="Games and quizzes" data-board-overlay className="fixed inset-0 z-[96] flex flex-col bg-[#0A3B3E] text-white">
      <div className="flex items-center gap-2 border-b border-white/10 px-2 py-1.5 sm:px-3">
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10 sm:flex"><BoardIcon name="game" /></span>
        <p className="min-w-0 flex-1 truncate text-sm font-black">{current ? `${titleOf(current)}` : "Games & quizzes"}</p>
        {current && live && (
          <label className={`${btn} bg-white/10`}>
            <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} className="h-4 w-4 accent-amber-400" /> Let learners play
          </label>
        )}
        {current && live && shared && (
          <button type="button" onClick={() => { setWatchOn((v) => !v); void loadRounds(); }} aria-pressed={watchOn} aria-label={`Watch learners play, ${here} playing`} className={`${btn} ${watchOn ? "bg-amber-400 text-[#0A3B3E]" : "bg-white/10 hover:bg-white/15"}`}>👀 Watch · {here}</button>
        )}
        {current && <button type="button" onClick={() => { setPlaying(null); setShared(false); }} className={`${btn} bg-white/10 hover:bg-white/15`}>All games</button>}
        <button type="button" onClick={onClose} aria-label="Hide games" title="Hide — back to the board"
          className={`${btn} bg-white/10 hover:bg-white/15`}><BoardIcon name="down" className="h-4 w-4" /><span className="hidden sm:inline">Hide</span></button>
        <button type="button" onClick={end} aria-label={current ? "End the game" : "Close games"} title={current ? "End the game" : "Close"}
          className={`${btn} bg-red-500/90 hover:bg-red-500`}><BoardIcon name="close" className="h-4 w-4" />{current ? "End" : "Close"}</button>
      </div>

      {current ? (
        <div className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <Player pick={current} onExit={() => { setPlaying(null); setShared(false); }} exitLabel="All games" />
          {watchOn && shared && (
            <GameWatch live={liveHere} people={people} watching={watching} onWatch={setWatching} rounds={rounds} roundsErr={roundsErr}
              onRefresh={loadRounds} onClose={() => { setWatchOn(false); setWatching(null); }} />
          )}
        </div>
      ) : (
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
          <div className="mx-auto max-w-5xl">
            <div role="tablist" aria-label="Games or quizzes" className="flex gap-1 rounded-2xl bg-white/5 p-1 sm:inline-flex">
              {([["games", "🎮 Class games"], ["quizzes", "⚡ Ready-made quizzes"]] as const).map(([k, label]) => (
                <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
                  className={`min-h-[40px] flex-1 rounded-xl px-4 text-sm font-black ${tab === k ? "bg-white text-[#0A3B3E]" : "text-white/75"}`}>{label}</button>
              ))}
            </div>
            <p className="mt-3 text-xs text-white/55">Primary sets follow the England curriculum (EYFS, Key Stages 1 and 2). SSS sets follow the WAEC syllabus.</p>
            <div className="mt-3 flex gap-2 overflow-x-auto pb-1" aria-label="Filter">
              {(["all", "eyfs", "ks1", "ks2", "junior", "senior"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={stage === s} onClick={() => setStage(s)} className={chip(stage === s)}>{s === "all" ? "All ages" : s === "junior" || s === "senior" ? AGE_LABEL[s] : UK_STAGE_LABEL[s]}</button>
              ))}
              <span className="mx-1 w-px shrink-0 bg-white/15" aria-hidden />
              {(["all", "Maths", "English", "Science"] as const).map((s) => (
                <button key={s} type="button" aria-pressed={subject === s} onClick={() => setSubject(s)} className={chip(subject === s)}>{s === "all" ? "All subjects" : s}</button>
              ))}
            </div>
            {note && <p role="alert" className="mt-3 rounded-xl bg-red-500/15 px-3 py-2 text-sm font-bold text-red-200">{note}</p>}

            {tab === "games" ? (
              <>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {sets.map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => setPlaying(pickKey({ kind: "uk", id: s.id }))}
                        className="flex h-full w-full items-start gap-3 rounded-2xl p-3 text-left ring-1 ring-white/10 transition hover:ring-white/40"
                        style={{ background: `linear-gradient(135deg, ${SUBJECT_COLORS[s.subject][0]}55, ${SUBJECT_COLORS[s.subject][1]}33)` }}>
                        <span className="text-3xl" aria-hidden>{s.emoji}</span>
                        <span className="min-w-0">
                          <span className="block text-sm font-black">{s.title}</span>
                          <span className="block text-[11px] font-bold text-white/70">{s.year} · {s.subject}</span>
                          <span className="mt-0.5 block text-xs text-white/55">{s.topic}</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
                {arcade.length > 0 && (
                  <>
                    <div className="mt-6 flex flex-wrap items-center gap-2">
                      <p className="text-sm font-black">Quick-fire arcade games</p>
                      <span className="text-xs text-white/55">Questions made up fresh every round.</span>
                      <div className="ml-auto flex gap-1 rounded-full bg-white/5 p-1" role="radiogroup" aria-label="Difficulty">
                        {(["easy", "medium", "hard"] as const).map((d) => (
                          <button key={d} type="button" role="radio" aria-checked={difficulty === d} onClick={() => setDifficulty(d)}
                            className={`min-h-[32px] rounded-full px-3 text-xs font-black capitalize ${difficulty === d ? "bg-amber-400 text-[#0A3B3E]" : "text-white/70"}`}>{d}</button>
                        ))}
                      </div>
                    </div>
                    {arcade.map((grp) => (
                      <section key={grp.stage} aria-label={GROUP_LABEL[grp.stage]}>
                        <h3 className="mt-4 text-xs font-black uppercase tracking-wider text-amber-300">{GROUP_LABEL[grp.stage]} <span className="text-white/45">· {grp.games.length}</span></h3>
                        <ul className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                          {grp.games.map((g) => (
                            <li key={g.id}>
                              <button type="button" onClick={() => setPlaying(pickKey({ kind: "arcade", id: g.id, difficulty }))}
                                className="flex h-full w-full items-start gap-3 rounded-2xl p-3 text-left ring-1 ring-white/10 transition hover:ring-white/40"
                                style={{ background: `linear-gradient(135deg, ${g.colors[0]}55, ${g.colors[1]}33)` }}>
                                <span className="text-3xl" aria-hidden>{g.emoji}</span>
                                <span className="min-w-0">
                                  <span className="block text-sm font-black">{g.title}</span>
                                  <span className="block text-[11px] font-bold text-white/60">{g.band}</span>
                                  <span className="mt-0.5 block text-xs text-white/60">{g.tagline}</span>
                                </span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                  </>
                )}
              </>
            ) : (
              <>
                {!live && <p className="mt-4 rounded-xl bg-white/5 px-3 py-2 text-sm text-white/70">Live quizzes run in a class — open these from the board during a live class. You can still play any of them as a game.</p>}
                {live && onLaunchQuiz && (
                  <section aria-label="Quiz from any skill" className="mt-4 rounded-2xl bg-white/5 p-3 ring-1 ring-amber-300/40">
                    <p className="text-sm font-black">⚡ Make a quiz from any skill <span className="text-xs font-bold text-white/55">· fresh questions each time</span></p>
                    <div className="mt-2 flex flex-wrap items-end gap-2 text-xs font-bold">
                      <label className="grid gap-1">Skill
                        <select value={qSkill} onChange={(e) => setQSkill(e.target.value)} className="min-h-[40px] rounded-lg bg-[#0A3B3E] px-2 text-sm text-white ring-1 ring-white/20">
                          {QUIZ_SKILLS.map((x) => <option key={x.skill} value={x.skill}>{x.label}</option>)}
                        </select>
                      </label>
                      <label className="grid gap-1">Level
                        <select value={difficulty} onChange={(e) => setDifficulty(e.target.value as Difficulty)} className="min-h-[40px] rounded-lg bg-[#0A3B3E] px-2 text-sm capitalize text-white ring-1 ring-white/20">
                          {(["easy", "medium", "hard"] as const).map((d) => <option key={d} value={d}>{d}</option>)}
                        </select>
                      </label>
                      <label className="grid gap-1">Questions
                        <select value={qCount} onChange={(e) => setQCount(Number(e.target.value))} className="min-h-[40px] rounded-lg bg-[#0A3B3E] px-2 text-sm text-white ring-1 ring-white/20">
                          {[5, 8, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
                        </select>
                      </label>
                      <label className="grid gap-1">Seconds each
                        <select value={qSecs} onChange={(e) => setQSecs(Number(e.target.value))} className="min-h-[40px] rounded-lg bg-[#0A3B3E] px-2 text-sm text-white ring-1 ring-white/20">
                          {[10, 15, 20, 30, 45].map((n) => <option key={n} value={n}>{n}s</option>)}
                        </select>
                      </label>
                      <button type="button" disabled={!!launching} onClick={launchSkill} className={`${btn} bg-amber-400 text-[#0A3B3E] hover:bg-amber-300`}>{launching === "skill" ? "Launching…" : "Launch live quiz"}</button>
                    </div>
                  </section>
                )}
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {sets.map((s) => (
                    <li key={s.id} className="flex items-center gap-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl" style={{ background: `linear-gradient(135deg, ${SUBJECT_COLORS[s.subject][0]}, ${SUBJECT_COLORS[s.subject][1]})` }} aria-hidden>{s.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-black">{s.title}</p>
                        <p className="text-[11px] font-bold text-white/60">{s.year} · {s.subject} · {s.questions.length} questions</p>
                      </div>
                      <button type="button" onClick={() => setPlaying(pickKey({ kind: "uk", id: s.id }))} className={`${btn} bg-white/10 hover:bg-white/15`}>Game</button>
                      {live && onLaunchQuiz && (
                        <button type="button" disabled={!!launching} onClick={() => launch(s)} aria-label={`Launch ${s.title} as a live quiz`}
                          className={`${btn} bg-amber-400 text-[#0A3B3E] hover:bg-amber-300`}>{launching === s.id ? "Launching…" : "Live quiz"}</button>
                      )}
                    </li>
                  ))}
                </ul>
              </>
            )}
            {!sets.length && (tab === "quizzes" || !arcade.length) && <p className="mt-6 text-center text-sm text-white/50">{tab === "quizzes" && arcade.length ? "Ready-made quizzes are for early years and primary — the secondary games are in Class games." : "Nothing for that choice yet — try another age or subject."}</p>}
          </div>
        </div>
      )}
    </div>
  );
}
