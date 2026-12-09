// IGCSE biology practicals (Cambridge 0610 / Edexcel / AQA style), on the lab bench:
// catalase and temperature, vitamin C, diffusion in agar cubes, amylase and pH, and germination.
import { BENCH, SHELF, between, fix, round, type Practical, type Step } from "@/lib/lab/bench/types";
import { got, numField, pickField, within } from "@/lib/lab/bench/igcseKit";

const mixHex = (a: string, b: string, t: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16), k = Math.max(0, Math.min(1, t));
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, "0")).join("")}`;
};

// ── Catalase: liver and hydrogen peroxide ─────────────────────────────────
type Ca = { max: number; noise: number[]; liver: boolean; poured: boolean; min: number };
const CA_T = [5, 20, 37, 70];
const foamAt = (s: Ca, i: number) => { const T = CA_T[i], r = T <= 37 ? Math.exp(-(((T - 37) / 22) ** 2)) : Math.exp(-(((T - 37) / 12) ** 2)); return Math.max(0, Math.round(s.max * r + s.noise[i])); };
export const catalase: Practical<Ca> = {
  slug: "catalase", title: "Catalase: liver and hydrogen peroxide", subject: "biology",
  aim: "Add hydrogen peroxide to liver kept at four temperatures, measure the height of the foam, and find where the enzyme catalase works best.",
  safety: ["Wear eye protection — hydrogen peroxide can bleach skin and clothes.", "Wash your hands after handling raw liver."],
  init: (r) => ({ max: Math.round(between(r, 50, 62, 0)), noise: CA_T.map((_, i) => (i === 3 ? 0 : Math.round((r() - 0.5) * 2))), liver: false, poured: false, min: 0 }),
  layout: (s) => [
    { id: "liver", kind: "dish", x: 200, y: BENCH, label: "Liver pieces", hidden: s.liver, props: { colour: "#7F1D1D", piece: "granules", name: "liver" } },
    { id: "h2o2", kind: "bottle", x: 380, y: SHELF, label: "Hydrogen peroxide", props: { liquid: "#F8FAFC", text: "H₂O₂\n10 vol", cap: "#7C3AED" } },
    { id: "rack", kind: "rack", x: 800, y: BENCH, label: "Tubes in water baths at 5, 20, 37 and 70 °C", props: { tubes: CA_T.map((T, i) => ({ label: `${T}°`, level: s.poured ? 0.45 : s.liver ? 0.12 : 0.05, colour: "#F1F5F9", ...(s.liver ? { metal: "#7F1D1D" } : {}),
      bubbles: s.poured ? Math.min(4, Math.ceil((foamAt(s, i) * Math.min(1, s.min)) / 14)) : 0 })) } },
    { id: "watch", kind: "stopwatch", x: 1230, y: SHELF, label: "Stopwatch", props: { t: s.min * 60 } },
  ],
  steps: [
    { id: "liver", group: "Set up", title: "Put a piece of liver in each tube", how: "Same size pieces, in tubes kept in water baths at 5, 20, 37 and 70 °C for 5 minutes.", action: { type: "drag", item: "liver", onto: "rack" }, apply: (s) => ({ ...s, liver: true }) },
    { id: "pour", title: "Add the same volume of hydrogen peroxide to each", how: "5 cm³ each, then start the stopwatch.", action: { type: "drag", item: "h2o2", onto: "rack", pour: true }, apply: (s) => ({ ...s, poured: true, min: 0 }) },
    { id: "wait", title: "Leave them for 1 minute", how: "Oxygen gas is made, and the foam rises up the tube.", action: { type: "wait", label: "Wait 1 minute", minutes: 1 }, tick: (s, sec) => ({ ...s, min: Math.min(1, s.min + sec * 0.4) }), finished: (s) => s.min >= 1, note: () => "The 37 °C tube has the most foam." },
    { id: "foam", group: "Measure", title: "Measure the height of the foam in each tube", how: "Read the foam height from the ruler, in mm.",
      action: { type: "record", fields: CA_T.map((T, i) => numField<Ca>(`f${i}`, `Foam at ${T} °C`, "mm", (s) => foamAt(s, i), within(2), "Measure from the liquid's surface to the top of the foam.", 0)) } },
    { id: "opt", group: "Conclusion", title: "Find the best temperature", how: "The most foam means the fastest reaction.",
      action: { type: "record", fields: [
        pickField<Ca>("best", "Catalase works fastest at", CA_T.map((T) => `${T} °C`), (_s, v) => { const f = CA_T.map((_, i) => got(v, `f${i}`, -1)), m = Math.max(...f); return `${CA_T[f.indexOf(m)]} °C`; }, "Which tube had the most foam?"),
        pickField<Ca>("why", "At 70 °C there is almost no foam because the enzyme", ["is denatured (its active site changes shape)", "has run out", "is too cold to work"], "is denatured (its active site changes shape)", "High temperatures change the shape of the enzyme."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Temperature / °C", "Foam height / mm"], rows: CA_T.map((T, i) => [String(T), v[`f${i}`] ?? "—"]) }],
  graph: (_s, v) => { const points = CA_T.map((T, i) => [T, got(v, `f${i}`)] as [number, number]).filter((p) => Number.isFinite(p[1])); return points.length ? { title: "Foam height against temperature", x: "temperature / °C", y: "foam height / mm", points } : null; },
  conclusion: () => "Catalase breaks hydrogen peroxide into water and oxygen, and the oxygen makes the foam. It worked best near body temperature (37 °C), slowly when cold, and not at all at 70 °C, where heat has denatured it — its active site changes shape and the substrate no longer fits.",
};

// ── Vitamin C in fruit juice (DCPIP) ──────────────────────────────────────
type Vc = { need: number[]; j: number; drops: number };
const JUICES = ["Orange juice", "Apple juice", "Lemon juice"], JCOL = ["#FB923C", "#FDE68A", "#FEF08A"];
export const vitaminC: Practical<Vc> = {
  slug: "vitamin-c", title: "Vitamin C in fruit juice", subject: "biology",
  aim: "Add fruit juice drop by drop to blue DCPIP solution until it turns colourless, and compare the vitamin C in three juices.",
  safety: ["Wear eye protection.", "Don't taste anything in the lab."],
  init: (r) => ({ need: [Math.round(between(r, 8, 11, 0)), Math.round(between(r, 38, 48, 0)), Math.round(between(r, 7, 10, 0))], j: 0, drops: 0 }),
  layout: (s) => [
    { id: "juice", kind: "dropper", x: 250, y: BENCH, label: JUICES[s.j], props: { liquid: JCOL[s.j], text: JUICES[s.j].replace(" ", "\n") } },
    { id: "tube", kind: "rack", x: 640, y: BENCH, label: "1 cm³ DCPIP (blue)", props: { tubes: [{ label: "", level: 0.3, colour: mixHex("#1D4ED8", "#F8FAFC", s.drops / s.need[s.j]) }] } },
    { id: "count", kind: "tally", x: 1000, y: BENCH, label: "Drops added", props: { count: Math.floor(s.drops) } },
  ],
  steps: JUICES.flatMap((j, i): Step<Vc>[] => [
    { id: `add${i}`, group: i === 0 ? "Test each juice" : undefined, title: `Add ${j.toLowerCase()} to the DCPIP, drop by drop`, how: "Swirl the tube after each drop. Stop when the blue colour has just disappeared.", action: { type: "wait", label: "Add drop by drop", minutes: 0 },
      apply: (s) => ({ ...s, j: i, drops: 0 }), tick: (s, sec) => ({ ...s, drops: Math.min(s.need[i], s.drops + sec * 6) }), finished: (s) => s.drops >= s.need[i], note: () => "The blue colour has just gone — that's the end point." },
    { id: `n${i}`, title: `Record the number of drops (${j.toLowerCase()})`, how: "Read the drop counter.", magnify: "count",
      action: { type: "record", fields: [numField<Vc>(`n${i}`, `Drops of ${j.toLowerCase()}`, undefined, (s) => s.need[i], within(1), "Read the drop counter at the moment the blue disappeared.", 0)] } },
  ]).concat([
    { id: "best", group: "Conclusion", title: "Which juice has the most vitamin C?", how: "Vitamin C decolourises DCPIP — the less juice you need, the more vitamin C it has.",
      action: { type: "record", fields: [
        pickField<Vc>("best", "Most vitamin C", JUICES, (_s, v) => { const n = JUICES.map((_, i) => got(v, `n${i}`, 1e9)); return JUICES[n.indexOf(Math.min(...n))]; }, "Which juice needed the fewest drops?"),
        pickField<Vc>("few", "Needing fewer drops means the juice has", ["more vitamin C", "less vitamin C", "the same vitamin C"], "more vitamin C", "Each drop of vitamin C-rich juice does more work."),
      ] } },
  ] as Step<Vc>[]),
  results: (_s, v) => [{ title: "Results", columns: ["Juice", "Drops to decolourise 1 cm³ DCPIP"], rows: JUICES.map((j, i) => [j, v[`n${i}`] ?? "—"]) }],
  conclusion: (s) => `Orange and lemon juice needed only about ${s.need[0]}–${s.need[2]} drops, apple juice about ${s.need[1]}, so citrus fruits are the richest in vitamin C. For a fair test use the same volume of DCPIP each time, and drops of the same size.`,
};

// ── Diffusion in agar cubes ───────────────────────────────────────────────
type Dc = { noise: number[]; poured: boolean; min: number };
const SIZES = [1, 2, 3];
const clearAt = (s: Dc, i: number) => round(2.1 * SIZES[i] ** 2 * (1 + s.noise[i]), 1);
export const diffusionCubes: Practical<Dc> = {
  slug: "diffusion-cubes", title: "Diffusion in agar cubes", subject: "biology",
  aim: "Time how long acid takes to turn pink agar cubes of three sizes colourless, and see how surface area to volume ratio affects diffusion.",
  safety: ["Dilute hydrochloric acid is an irritant — wear eye protection.", "Cut the agar on a tile, away from your fingers."],
  init: (r) => ({ noise: SIZES.map(() => between(r, -0.04, 0.04, 3)), poured: false, min: 0 }),
  layout: (s) => [
    { id: "acid", kind: "bottle", x: 240, y: SHELF, label: "Dilute hydrochloric acid", props: { liquid: "#E0F2FE", text: "HCl\n0.1 mol/dm³", cap: "#DC2626" } },
    { id: "tile", kind: "spot-tile", x: 720, y: BENCH, label: "Agar cubes in acid: 1 cm, 2 cm, 3 cm", props: { wells: SIZES.map((_, i) => mixHex("#F472B6", "#F8FAFC", s.poured ? s.min / clearAt(s, i) : 0)) } },
    { id: "watch", kind: "stopwatch", x: 1150, y: BENCH, label: "Stopwatch", props: { t: s.min * 60 } },
  ],
  steps: [
    { id: "pour", group: "Set up", title: "Cover each pink agar cube with dilute acid", how: "The agar contains phenolphthalein, so it is pink in alkali and colourless in acid. Start the stopwatch.", action: { type: "drag", item: "acid", onto: "tile", pour: true }, apply: (s) => ({ ...s, poured: true, min: 0 }) },
    { id: "wait", title: "Watch until all three cubes are colourless", how: "The acid diffuses in from the outside.", action: { type: "wait", label: "Wait and watch", minutes: 25 }, tick: (s, sec) => ({ ...s, min: Math.min(clearAt(s, 2), s.min + sec * 7) }), finished: (s) => s.min >= clearAt(s, 2), note: () => "The smallest cube lost its colour first." },
    { id: "t", group: "Record", title: "Record the time each cube went colourless", how: "The stopwatch log shows when each cube lost its colour.",
      show: (s) => ({ title: "Stopwatch log", columns: ["Cube", "Went colourless at / min"], rows: SIZES.map((z, i) => [`${z} cm`, fix(clearAt(s, i), 1)]) }),
      action: { type: "record", fields: SIZES.map((z, i) => numField<Dc>(`t${i}`, `${z} cm cube`, "min", (s) => clearAt(s, i), within(0.4), "Copy the time from the stopwatch log.", 1)) } },
    { id: "sav", title: "Work out the surface area ÷ volume for each cube", how: "Surface area = 6 × side²; volume = side³, so SA:V = 6 ÷ side.",
      action: { type: "record", fields: SIZES.map((z, i) => numField<Dc>(`r${i}`, `SA:V of the ${z} cm cube`, undefined, () => 6 / z, within(0.05), "SA = 6 × side²,  V = side³. Divide.", 1)) } },
    { id: "why", group: "Conclusion", title: "Explain your results", how: "Compare the cube sizes.",
      action: { type: "record", fields: [
        pickField<Dc>("fast", "The cube that decolourised fastest was", ["the smallest", "the largest", "all the same"], "the smallest", "Which time was shortest?"),
        pickField<Dc>("why", "Small cubes change faster because they have", ["a larger surface area to volume ratio", "a smaller surface area", "more acid inside"], "a larger surface area to volume ratio", "More surface for each bit of volume means a shorter diffusion distance."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Cube side / cm", "SA : V", "Time to colourless / min"], rows: SIZES.map((z, i) => [String(z), v[`r${i}`] ?? "—", v[`t${i}`] ?? "—"]) }],
  graph: (_s, v) => { const points = SIZES.map((_, i) => [got(v, `r${i}`), got(v, `t${i}`)] as [number, number]).filter((p) => p.every(Number.isFinite)); return points.length ? { title: "Time to colourless against SA:V", x: "SA : V", y: "time / min", points } : null; },
  conclusion: () => "The 1 cm cube (SA:V = 6) lost its colour fastest and the 3 cm cube (SA:V = 2) slowest. A large surface area to volume ratio means substances have a short way to diffuse to the middle — which is why cells are small and organs like lungs and villi are folded.",
};

// ── Amylase and pH ─────────────────────────────────────────────────────────
type Ap = { opt: number; run: number; secs: number };
const PH = [3, 5, 7, 9];
export const starchGonePh = (s: { opt: number }, ph: number) => { const r = Math.exp(-(((ph - s.opt) / 1.5) ** 2)); return Math.min(600, Math.ceil(60 / Math.max(r, 1e-6) / 30) * 30); };
const apPts = (v: Record<string, string>) => PH.map((p, i) => [p, got(v, `t${i}`)] as [number, number]).filter((p) => Number.isFinite(p[1]) && p[1] > 0).map(([p, t]) => [p, round(1000 / t, 2)] as [number, number]);
const apBest = (v: Record<string, string>) => { const pts = PH.map((p, i) => [p, got(v, `t${i}`)] as [number, number]).filter((p) => Number.isFinite(p[1])); return pts.length ? pts.reduce((a, b) => (b[1] < a[1] ? b : a))[0] : null; };
export const amylasePh: Practical<Ap> = {
  slug: "amylase-ph", title: "Amylase and pH", subject: "biology",
  aim: "Time how long amylase takes to digest starch in buffers of different pH, testing with iodine every 30 seconds, and find its optimum pH.",
  safety: ["Wear eye protection; iodine stains and irritates.", "Wash your hands after the practical."],
  init: (r) => ({ opt: between(r, 6.6, 7.2, 1), run: -1, secs: 0 }),
  layout: (s) => {
    const t = s.run >= 0 ? starchGonePh(s, PH[s.run]) : 0, done = Math.floor(s.secs / 30);
    return [
      { id: "iodine", kind: "dropper", x: 130, y: SHELF, label: "Iodine", props: { liquid: "#B45309", text: "Iodine\nsolution", amber: true } },
      ...PH.map((p, i) => ({ id: `buf${i}`, kind: "bottle", x: 270 + i * 110, y: SHELF, label: `Buffer pH ${p}`, props: { liquid: ["#FCA5A5", "#FDBA74", "#86EFAC", "#93C5FD"][i], text: `pH ${p}\nbuffer`, cap: "#475569" } })),
      { id: "tile", kind: "spot-tile-20", x: 420, y: BENCH, label: "Spotting tile (a drop every 30 s)", props: { wells: Array.from({ length: 20 }, (_, k) => (k < done && s.run >= 0 ? ((k + 1) * 30 < t ? "#1E1B4B" : "#C2731B") : "#F1F5F9")) } },
      { id: "tube", kind: "rack", x: 860, y: BENCH, label: "Starch + amylase", props: { tubes: [{ label: s.run >= 0 ? `pH ${PH[s.run]}` : "", level: 0.55, colour: "#F1F5F9" }] } },
      { id: "watch", kind: "stopwatch", x: 1180, y: BENCH, label: "Stopwatch", props: { t: s.secs } },
    ];
  },
  steps: [
    ...PH.flatMap((p, i): Step<Ap>[] => [
      { id: `buf${i}`, group: i === 0 ? "Time each pH" : undefined, title: `Add the pH ${p} buffer`, how: "Mix 2 cm³ of starch, 1 cm³ of amylase and 1 cm³ of this buffer in a tube.", action: { type: "drag", item: `buf${i}`, onto: "tube" }, apply: (s) => ({ ...s, run: i, secs: 0 }) },
      { id: `mix${i}`, title: "Test a drop every 30 seconds", how: "Put a drop on the spotting tile with iodine: blue-black means starch is still there.", action: { type: "wait", label: "Test every 30 s", minutes: 0 },
        tick: (s, sec) => ({ ...s, secs: Math.min(starchGonePh(s, p), s.secs + sec * 120) }), finished: (s) => s.secs >= starchGonePh(s, p),
        note: (s) => (starchGonePh(s, p) >= 600 ? "Still blue-black after 10 minutes: at this pH the amylase barely works." : "The iodine stayed orange-brown: all the starch has been digested.") },
      { id: `t${i}`, title: `Record the time (pH ${p})`, how: "The time of the first drop that stayed orange-brown (or 600 s if it never did).",
        action: { type: "record", fields: [numField<Ap>(`t${i}`, `Time at pH ${p}`, "s", (s) => starchGonePh(s, p), within(0.5), "Count the blue-black wells: each one is 30 s.", 0)] } },
    ]),
    { id: "opt", group: "Conclusion", title: "Find the optimum pH", how: "The optimum is where the starch disappeared fastest.",
      action: { type: "record", fields: [
        numField<Ap>("opt", "Optimum pH", undefined, (_s, v) => apBest(v) ?? 7, within(1), "Which pH had the shortest time?", 0),
        pickField<Ap>("why", "At very low or high pH the enzyme", ["is denatured (its shape changes)", "is used up", "makes more starch"], "is denatured (its shape changes)", "Extreme pH changes the active site."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["pH", "Time / s", "Rate (1000 ÷ t) / s⁻¹"], rows: PH.map((p, i) => { const t = got(v, `t${i}`); return [String(p), Number.isFinite(t) ? String(t) : "—", t ? fix(1000 / t, 2) : "—"]; }) }],
  graph: (_s, v) => { const points = apPts(v); return points.length ? { title: "Rate against pH", x: "pH", y: "1000 ÷ time / s⁻¹", points } : null; },
  conclusion: (s, v) => `Salivary amylase works fastest at about pH ${v.opt ?? "…"} (true optimum ${fix(s.opt, 1)}). In acid or alkali the enzyme's active site changes shape and it is denatured, so starch no longer fits.`,
};

// ── Germination: what do seeds need? ──────────────────────────────────────
type Ge = { set: boolean; days: number };
const GERM = [
  { t: "A", what: "Damp cotton wool, air, room temperature", yes: true },
  { t: "B", what: "Dry cotton wool (no water)", yes: false },
  { t: "C", what: "Boiled water under oil (no air)", yes: false },
  { t: "D", what: "Damp cotton wool in the fridge (cold)", yes: false },
];
const GERM_OPTS = ["Germinated", "Did not germinate"];
export const germination: Practical<Ge> = {
  slug: "germination", title: "Germination: what do seeds need?", subject: "biology",
  aim: "Set up bean seeds in four different conditions and find out what a seed needs in order to germinate.",
  safety: ["Wash your hands after handling seeds and soil.", "Don't eat the seeds."],
  init: () => ({ set: false, days: 0 }),
  layout: (s) => [{ id: "rack", kind: "rack", x: 700, y: BENCH, label: "Tubes A–D, each with seeds", props: { tubes: GERM.map((g) => ({ label: g.t, level: !s.set ? 0.1 : g.t === "B" ? 0.15 : g.t === "C" ? 0.55 : 0.35, colour: g.t === "C" ? "#E0F2FE" : "#F1F5F9", metal: g.yes ? mixHex("#A16207", "#16A34A", Math.min(1, s.days / 5)) : "#A16207" })) } }],
  steps: [
    { id: "set", group: "Set up", title: "Set up the four tubes", how: "Each has the same number of seeds. A: damp, room temperature. B: dry. C: boiled water and oil. D: damp, in the fridge.", action: { type: "tap", item: "rack", label: "Set up the tubes" }, apply: (s) => ({ ...s, set: true, days: 0 }) },
    { id: "wait", title: "Leave them for 5 days", how: "Keep A, B and C at room temperature, and D in the fridge.", action: { type: "wait", label: "Wait 5 days", minutes: 5 }, tick: (s, sec) => ({ ...s, days: Math.min(5, s.days + sec * 2) }), finished: (s) => s.days >= 5, note: () => "Only the seeds in tube A have grown shoots." },
    { id: "obs", group: "Observe", title: "Did the seeds germinate?", how: "Look for a root or shoot coming out of the seed.",
      action: { type: "record", fields: GERM.map((g) => pickField<Ge>(`g${g.t}`, `${g.t}: ${g.what.split(",")[0]}`, GERM_OPTS, g.yes ? "Germinated" : "Did not germinate", "Look for a root or a shoot.")) } },
    { id: "why", group: "Conclusion", title: "What do seeds need to germinate?", how: "Compare each tube with A.",
      action: { type: "record", fields: [
        pickField<Ge>("need", "Germination needs", ["water, oxygen and a suitable temperature", "light and soil", "water only"], "water, oxygen and a suitable temperature", "B lacked water, C lacked oxygen and D was too cold."),
        pickField<Ge>("light", "Light is", ["not needed for germination", "essential for germination"], "not needed for germination", "Seeds germinate underground, in the dark."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Tube", "Conditions", "Result"], rows: GERM.map((g) => [g.t, g.what, v[`g${g.t}`] ?? "—"]) }],
  conclusion: () => "Only the seeds with water, oxygen and a suitable (warm) temperature germinated. Water softens the seed coat and activates the enzymes; oxygen is needed for respiration to release energy; warmth lets the enzymes work. Light isn't needed — seeds germinate underground.",
};

// ── Energy in food: burning a peanut and a cracker ────────────────────────
type Ef = { eff: number; T0: number; burnt: [number, number]; m0: [number, number]; i: 0 | 1; lit: boolean; prog: number };
const FOODS = [{ n: "peanut", E: 24 }, { n: "cracker", E: 17 }];
const efDT = (s: Ef, i: number) => round((s.eff * FOODS[i].E * 1000 * s.burnt[i]) / (50 * 4.18), 1);
const efT = (s: Ef) => round(s.T0 + efDT(s, s.i) * s.prog, 1);
const efM = (s: Ef) => round(s.m0[s.i] - s.burnt[s.i] * s.prog, 2);
export const energyFood: Practical<Ef> = {
  slug: "energy-food", title: "Energy in food: burning a peanut", subject: "biology",
  aim: "Burn a peanut and a cracker under a tube of water, and use the temperature rise to find how much energy each food contains per gram.",
  safety: ["Wear eye protection and tie hair back.", "Don't do this if anyone has a nut allergy — use the cracker only.", "The burning food is hot: hold it on a mounted needle, never in your fingers."],
  init: (r) => ({ eff: between(r, 0.25, 0.35, 3), T0: between(r, 19, 22, 1), burnt: [between(r, 0.5, 0.75, 2), between(r, 0.5, 0.75, 2)], m0: [between(r, 0.9, 1.2, 2), between(r, 0.9, 1.2, 2)], i: 0, lit: false, prog: 0 }),
  layout: (s) => [
    { id: "food", kind: "bunsen", x: 420, y: BENCH, label: `Burning ${FOODS[s.i].n} on a mounted needle`, props: { lit: s.lit && s.prog < 1, air: 100 } },
    { id: "tube", kind: "thermo-beaker", x: 740, y: BENCH, label: "50 cm³ water in a boiling tube", props: { T: efT(s) } },
    { id: "balance", kind: "balance", x: 1060, y: BENCH, label: "Balance (food on its holder)", props: { reading: efM(s) } },
  ],
  steps: FOODS.flatMap((f, i): Step<Ef>[] => [
    ...(i ? [{ id: "swap", group: "Second food", title: "Fit the cracker and fresh water", how: "50 cm³ of cold water again, the tube at the same height above the food.", action: { type: "tap", item: "food", label: "Change the food" } as const, apply: (s: Ef) => ({ ...s, i: 1 as const, lit: false, prog: 0 }) } satisfies Step<Ef>] : []),
    { id: `a${i}`, group: i ? undefined : "First food: peanut", title: "Read the water temperature and the food's mass", how: "Read the thermometer, then the balance.", magnify: "tube",
      action: { type: "record", fields: [numField<Ef>(`Ta${i}`, "Starting temperature", "°C", (s) => s.T0, within(0.5), "Read where the red liquid stops.", 1), numField<Ef>(`ma${i}`, `Mass of ${f.n}`, "g", (s) => s.m0[i], within(0.01), "Copy the balance display.", 2)] } },
    { id: `light${i}`, title: `Light the ${f.n}`, how: "Light it in a Bunsen flame, then hold it straight under the tube.", action: { type: "tap", item: "food", label: "Light it" }, apply: (s) => ({ ...s, lit: true, prog: 0 }) },
    { id: `burn${i}`, title: "Let it burn and heat the water", how: "Keep the food close under the tube. Stir the water with the thermometer.", action: { type: "wait", label: "Heat the water", minutes: 0 }, tick: (s, sec) => ({ ...s, prog: Math.min(1, s.prog + sec * 0.15) }), finished: (s) => s.prog >= 1 },
    { id: `out${i}`, title: "Put the flame out", how: "Once it stops burning, put it out and let it cool.", action: { type: "tap", item: "food", label: "Put it out" }, apply: (s) => ({ ...s, lit: false }) },
    { id: `b${i}`, title: "Read the highest temperature and the new mass", how: "The temperature may keep rising a little after the flame is out — record the highest.", magnify: "tube",
      action: { type: "record", fields: [numField<Ef>(`Tb${i}`, "Final temperature", "°C", (s) => round(s.T0 + efDT(s, i), 1), within(0.5), "Read where the red liquid stops.", 1), numField<Ef>(`mb${i}`, `Mass of ${f.n} left`, "g", (s) => round(s.m0[i] - s.burnt[i], 2), within(0.01), "Copy the balance display.", 2)] } },
    { id: `q${i}`, title: "Work out the energy per gram", how: "Energy (J) = 50 g × 4.18 J/g/°C × temperature rise; divide by 1000 for kJ. Then divide by the mass of food burnt (g).",
      action: { type: "record", fields: [
        numField<Ef>(`q${i}`, "Energy to the water", "kJ", (_s, v) => (50 * 4.18 * (got(v, `Tb${i}`) - got(v, `Ta${i}`))) / 1000, within(0.03, 0.04), "50 × 4.18 × (final − starting temperature), ÷ 1000 to get kJ.", 2),
        numField<Ef>(`E${i}`, `Energy per gram of ${f.n}`, "kJ/g", (_s, v) => got(v, `q${i}`) / (got(v, `ma${i}`) - got(v, `mb${i}`)), within(0.3, 0.06), "Energy in kJ ÷ mass of food burnt (g).", 1)] } },
  ]).concat([
    { id: "cmp", group: "Conclusion", title: "Compare the foods", how: "Look at both results.",
      action: { type: "record", fields: [
        pickField<Ef>("more", "More energy per gram from", ["the peanut", "the cracker"], (_s, v) => (got(v, "E0") > got(v, "E1") ? "the peanut" : "the cracker"), "Which of your two results is bigger?"),
        pickField<Ef>("low", "Your values are lower than the true ones (peanut about 24 kJ/g) mainly because", ["heat is lost to the surroundings", "the thermometer was faulty", "water has no energy"], "heat is lost to the surroundings", "Where does the rest of the energy go?"),
        pickField<Ef>("fat", "Foods rich in fat, like nuts, release", ["more energy per gram than carbohydrates", "less energy per gram than carbohydrates", "no energy"], "more energy per gram than carbohydrates", "Fats store about twice the energy per gram."),
      ] } },
  ] as Step<Ef>[]),
  results: (_s, v) => [{ title: "Results", columns: ["", "Peanut", "Cracker"], rows: [["Start temp / °C", v.Ta0 ?? "—", v.Ta1 ?? "—"], ["Final temp / °C", v.Tb0 ?? "—", v.Tb1 ?? "—"], ["Mass burnt / g", fix(got(v, "ma0", 0) - got(v, "mb0", 0), 2), fix(got(v, "ma1", 0) - got(v, "mb1", 0), 2)], ["Energy / kJ", v.q0 ?? "—", v.q1 ?? "—"], ["Energy per gram / kJ/g", v.E0 ?? "—", v.E1 ?? "—"]] }],
  conclusion: (_s, v) => `You found ${v.E0 ?? "…"} kJ/g for the peanut and ${v.E1 ?? "…"} kJ/g for the cracker. The true values (about 24 and 17 kJ/g) are higher because much of the heat warms the air and the tube instead of the water, and the food doesn't burn completely. The peanut is rich in fat, which stores more energy per gram.`,
};

export const IGCSE_BIOLOGY: Practical[] = [catalase, vitaminC, diffusionCubes, amylasePh, germination, energyFood];
