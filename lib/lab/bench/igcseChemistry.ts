// IGCSE chemistry practicals (Cambridge 0620 / Edexcel / AQA style), on the lab bench:
// metal displacement, tests for gases, rusting, energy from fuels, and a solubility curve.
import { BENCH, SHELF, between, fix, round, type Practical, type Step } from "@/lib/lab/bench/types";
import { got, numField, pickField, within } from "@/lib/lab/bench/igcseKit";

const mixHex = (a: string, b: string, t: number) => {
  const p = (h: string, i: number) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16), k = Math.max(0, Math.min(1, t));
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k).toString(16).padStart(2, "0")).join("")}`;
};

// ── Displacement: metals in copper sulfate ─────────────────────────────────
type Dp = { poured: boolean; added: boolean; min: number };
const DISP = [
  { m: "Mg", colour: "#D1D5DB", fade: 0.95, obs: "fades quickly, brown solid forms" },
  { m: "Zn", colour: "#9CA3AF", fade: 0.85, obs: "fades quickly, brown solid forms" },
  { m: "Fe", colour: "#6B7280", fade: 0.5, obs: "fades slowly, brown solid forms" },
  { m: "Cu", colour: "#B45309", fade: 0, obs: "no change" },
];
const DISP_OPTS = ["fades quickly, brown solid forms", "fades slowly, brown solid forms", "no change"];
export const displacement: Practical<Dp> = {
  slug: "displacement", title: "Displacement: metals in copper sulfate", subject: "chemistry",
  aim: "Add four metals to copper sulfate solution, see which ones displace copper, and put the metals in order of reactivity.",
  safety: ["Wear eye protection — copper sulfate is harmful.", "Magnesium ribbon should be clean; keep it away from flames."],
  init: () => ({ poured: false, added: false, min: 0 }),
  layout: (s) => [
    { id: "cuso4", kind: "bottle", x: 220, y: SHELF, label: "Copper sulfate (aq)", props: { liquid: "#60A5FA", text: "CuSO₄\n0.5 mol/dm³", cap: "#2563EB" } },
    { id: "rack", kind: "rack", x: 700, y: BENCH, label: "Tubes: Mg, Zn, Fe, Cu", props: { tubes: DISP.map((d) => {
      const f = s.added ? d.fade * Math.min(1, s.min / 5) : 0;
      return { label: d.m, level: s.poured ? 0.5 : 0, colour: mixHex("#60A5FA", d.m === "Fe" ? "#D9F99D" : "#E0F2FE", f), ...(s.added ? { metal: d.colour } : {}), ...(s.added && f > 0.05 ? { ppt: "#92400E" } : {}) };
    }) } },
  ],
  steps: [
    { id: "pour", group: "Set up", title: "Pour copper sulfate solution into the four tubes", how: "Drag the bottle onto the test tube rack to pour about 5 cm³ into each.", action: { type: "drag", item: "cuso4", onto: "rack", pour: true }, apply: (s) => ({ ...s, poured: true }) },
    { id: "add", title: "Add a piece of each metal", how: "Magnesium, zinc, iron and copper — about the same size each.", action: { type: "tap", item: "rack", label: "Add the metals" }, apply: (s) => ({ ...s, added: true, min: 0 }) },
    { id: "wait", title: "Leave them for 5 minutes", how: "Watch the colour of the solution and the surface of each metal.", action: { type: "wait", label: "Wait 5 minutes", minutes: 5 },
      tick: (s, sec) => ({ ...s, min: Math.min(5, s.min + sec * 1.5) }), finished: (s) => s.min >= 5, note: () => "Some of the blue solutions have faded, and a brown solid has appeared on the metals." },
    { id: "obs", group: "Observations", title: "Record what happened in each tube", how: "Compare the colour of each solution with the one containing copper.",
      action: { type: "record", fields: DISP.map((d) => pickField<Dp>(`o${d.m}`, `${d.m} in copper sulfate`, DISP_OPTS, d.obs, "Look at the solution's colour and whether a brown solid formed.")) } },
    { id: "order", group: "Conclusion", title: "Put the metals in order of reactivity", how: "The more reactive metal displaces the less reactive one from its solution.",
      action: { type: "record", fields: [
        pickField<Dp>("order", "Most → least reactive", ["Mg, Zn, Fe, Cu", "Cu, Fe, Zn, Mg", "Zn, Mg, Cu, Fe"], "Mg, Zn, Fe, Cu", "The metal that reacted fastest is the most reactive."),
        pickField<Dp>("eq", "The reaction with iron is", ["Fe + CuSO₄ → FeSO₄ + Cu", "Cu + FeSO₄ → CuSO₄ + Fe", "Fe + CuSO₄ → Cu + FeSO₄ + H₂"], "Fe + CuSO₄ → FeSO₄ + Cu", "Iron takes the place of copper in the salt: no gas is made."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Metal", "What happened in copper sulfate"], rows: DISP.map((d) => [d.m, v[`o${d.m}`] ?? "—"]) }],
  conclusion: () => "Magnesium, zinc and iron displaced copper (a brown solid appeared and the blue colour faded); copper didn't, so it is the least reactive. Order: magnesium > zinc > iron > copper. A more reactive metal pushes a less reactive one out of its compound.",
};

// ── Tests for gases ────────────────────────────────────────────────────────
type Gt = { tested: number };
const GASES = [
  { g: "Hydrogen", f: "H₂", colour: "#F1F5F9", test: "A lighted splint", result: "burns with a squeaky pop" },
  { g: "Oxygen", f: "O₂", colour: "#F1F5F9", test: "A glowing splint", result: "relights" },
  { g: "Carbon dioxide", f: "CO₂", colour: "#F1F5F9", test: "Limewater", result: "turns milky (cloudy)" },
  { g: "Ammonia", f: "NH₃", colour: "#F1F5F9", test: "Damp red litmus paper", result: "turns blue" },
  { g: "Chlorine", f: "Cl₂", colour: "#D9F99D", test: "Damp blue litmus paper", result: "turns red, then is bleached white" },
];
const TESTS = GASES.map((x) => x.test), RESULTS = GASES.map((x) => x.result);
export const gasTests: Practical<Gt> = {
  slug: "gas-tests", title: "Testing for gases", subject: "chemistry",
  aim: "Carry out the standard test for hydrogen, oxygen, carbon dioxide, ammonia and chlorine, and record what you see.",
  safety: ["Chlorine and ammonia are toxic — work in a fume cupboard.", "Keep the lighted splint away from the hydrogen supply."],
  init: () => ({ tested: 0 }),
  layout: (s) => [{ id: "rack", kind: "rack", x: 700, y: BENCH, label: "Gas jars", props: { tubes: GASES.map((x, i) => ({ label: x.f, level: 0.6, colour: x.colour, ...(i === s.tested - 1 && x.f === "CO₂" ? { ppt: "#E5E7EB" } : {}) })) } }],
  steps: GASES.flatMap((x, i): Step<Gt>[] => [
    { id: `do${i}`, group: i === 0 ? "Tests" : undefined, title: `Test the ${x.g.toLowerCase()}`, how: `Choose the right test for ${x.g.toLowerCase()} and try it on the gas.`, action: { type: "tap", item: "rack", label: `Test ${x.f}` },
      apply: (s) => ({ ...s, tested: i + 1 }), note: () => `${x.test}: it ${x.result}.` },
    { id: `rec${i}`, title: `Record the test for ${x.g.toLowerCase()}`, how: "Which test did you use, and what did you see?",
      action: { type: "record", fields: [pickField<Gt>(`t${i}`, `Test for ${x.f}`, TESTS, x.test, "Which test is specific to this gas?"), pickField<Gt>(`r${i}`, `Result for ${x.f}`, RESULTS, x.result, "What happened to the splint, limewater or litmus?")] } },
  ]).concat([
    { id: "unk", group: "Apply it", title: "A gas relights a glowing splint. What is it?", how: "Use your results table.",
      action: { type: "record", fields: [pickField<Gt>("unk", "The gas is", GASES.map((x) => x.g), "Oxygen", "Which gas relights a glowing splint?"), pickField<Gt>("zn", "Zinc + hydrochloric acid gives off", ["hydrogen", "oxygen", "carbon dioxide"], "hydrogen", "Metals react with acids to make hydrogen.")] } },
  ]),
  results: (_s, v) => [{ title: "Results", columns: ["Gas", "Test", "Result"], rows: GASES.map((x, i) => [`${x.g} (${x.f})`, v[`t${i}`] ?? "—", v[`r${i}`] ?? "—"]) }],
  conclusion: () => "Hydrogen: lighted splint, squeaky pop. Oxygen: glowing splint relights. Carbon dioxide: limewater turns milky. Ammonia: damp red litmus turns blue. Chlorine: damp litmus is bleached white.",
};

// ── Rusting ────────────────────────────────────────────────────────────────
type Ru = { set: boolean; days: number };
const RUST = [
  { t: "A", what: "Nail in tap water (air and water)", rust: "Some rust", f: 0.7 },
  { t: "B", what: "Nail in boiled water under oil (no air)", rust: "No rust", f: 0 },
  { t: "C", what: "Nail in dry air with calcium chloride (no water)", rust: "No rust", f: 0 },
  { t: "D", what: "Nail in salt water (air, water and salt)", rust: "Lots of rust", f: 1 },
];
const RUST_OPTS = ["No rust", "Some rust", "Lots of rust"];
export const rusting: Practical<Ru> = {
  slug: "rusting", title: "Rusting: what does iron need?", subject: "chemistry",
  aim: "Leave iron nails in four different conditions for a week and find out what is needed for iron to rust.",
  safety: ["Handle the nails with care — the ends are sharp.", "Calcium chloride is an irritant: don't touch it."],
  init: () => ({ set: false, days: 0 }),
  layout: (s) => [{ id: "rack", kind: "rack", x: 700, y: BENCH, label: "Tubes A–D, with a nail in each", props: { tubes: RUST.map((r) => ({ label: r.t, level: s.set ? 0.55 : 0.1, colour: r.t === "D" ? "#CBD5E1" : "#E0F2FE", metal: mixHex("#94A3B8", "#B45309", r.f * Math.min(1, s.days / 7)) })) } }],
  steps: [
    { id: "set", group: "Set up", title: "Set up the four tubes", how: "A: tap water. B: boiled water with a layer of oil. C: calcium chloride, stopper on. D: salt water.", action: { type: "tap", item: "rack", label: "Set up the tubes" }, apply: (s) => ({ ...s, set: true, days: 0 }) },
    { id: "wait", title: "Leave them for a week", how: "Keep them all at room temperature.", action: { type: "wait", label: "Wait 7 days", minutes: 7 }, tick: (s, sec) => ({ ...s, days: Math.min(7, s.days + sec * 2.5) }), finished: (s) => s.days >= 7, note: () => "Tubes A and D have rusty nails; B and C look unchanged." },
    { id: "obs", group: "Observe", title: "How rusty is each nail?", how: "Compare with a fresh nail.",
      action: { type: "record", fields: RUST.map((r) => pickField<Ru>(`r${r.t}`, `${r.t}: ${r.what.split(" (")[0]}`, RUST_OPTS, r.rust, "Look at the colour of the nail — orange-brown is rust.")) } },
    { id: "why", group: "Conclusion", title: "What does iron need to rust?", how: "Which conditions had rust, and which had none?",
      action: { type: "record", fields: [
        pickField<Ru>("need", "Iron rusts when it is in contact with", ["both air (oxygen) and water", "water only", "air only"], "both air (oxygen) and water", "B had water but no air; C had air but no water."),
        pickField<Ru>("salt", "Salt makes rusting", ["faster", "slower", "no different"], "faster", "Compare tubes A and D."),
        pickField<Ru>("prev", "A good way to stop rusting is to", ["paint or galvanise the iron (keep out air and water)", "keep it warm and wet", "add salt"], "paint or galvanise the iron (keep out air and water)", "Stop either air or water reaching the iron."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Tube", "Conditions", "Rust?"], rows: RUST.map((r) => [r.t, r.what, v[`r${r.t}`] ?? "—"]) }],
  conclusion: () => "Rust (hydrated iron(III) oxide) only formed when both oxygen and water were present (tube A). With no air (B) or no water (C) the nails stayed bright; salt (D) speeds rusting up. Painting, oiling or galvanising keeps air and water away from the iron.",
};

// ── Energy from fuels: heating water ───────────────────────────────────────
type Fe = { eff: number; T0: number; burnt: [number, number]; m0: [number, number]; i: 0 | 1; lit: boolean; prog: number };
const FUELS = [{ n: "ethanol", E: 29.7 }, { n: "propan-1-ol", E: 33.6 }];
const dT = (s: Fe, i: number) => round((s.eff * FUELS[i].E * 1000 * s.burnt[i]) / (100 * 4.18), 1);
const tNow = (s: Fe) => round(s.T0 + dT(s, s.i) * s.prog, 1);
const mNow = (s: Fe) => round(s.m0[s.i] - s.burnt[s.i] * s.prog, 2);
export const fuelEnergy: Practical<Fe> = {
  slug: "fuel-energy", title: "Energy from fuels", subject: "chemistry",
  aim: "Burn ethanol and propan-1-ol under a can of water, find how much energy each releases per gram, and compare with the data-book values.",
  safety: ["Wear eye protection and tie hair back.", "Keep the spirit burners away from other flames, and put the flame out with the cap."],
  init: (r) => ({ eff: between(r, 0.3, 0.4, 3), T0: between(r, 19, 22, 1), burnt: [between(r, 0.9, 1.3, 2), between(r, 0.9, 1.3, 2)], m0: [between(r, 118, 126, 2), between(r, 118, 126, 2)], i: 0, lit: false, prog: 0 }),
  layout: (s) => [
    { id: "burner", kind: "bunsen", x: 420, y: BENCH, label: `Spirit burner: ${FUELS[s.i].n}`, props: { lit: s.lit && s.prog < 1, air: 100 } },
    { id: "can", kind: "thermo-beaker", x: 740, y: BENCH, label: "100 cm³ water in a can", props: { T: tNow(s) } },
    { id: "balance", kind: "balance", x: 1060, y: BENCH, label: "Balance (for the burner)", props: { reading: mNow(s) } },
  ],
  steps: FUELS.flatMap((f, i): Step<Fe>[] => [
    ...(i ? [{ id: "swap", group: "Second fuel", title: "Fit the propan-1-ol burner and fresh water", how: "100 cm³ of cold water again, the can the same height above the flame.", action: { type: "tap", item: "burner", label: "Change the burner" } as const, apply: (s: Fe) => ({ ...s, i: 1 as const, lit: false, prog: 0 }) } satisfies Step<Fe>] : []),
    { id: `a${i}`, group: i ? undefined : "First fuel: ethanol", title: "Read the water temperature and the burner's mass", how: "Read the thermometer, then the balance.", magnify: "can",
      action: { type: "record", fields: [numField<Fe>(`Ta${i}`, "Starting temperature", "°C", (s) => s.T0, within(0.5), "Read where the red liquid stops.", 1), numField<Fe>(`ma${i}`, "Mass of burner + fuel", "g", (s) => s.m0[i], within(0.01), "Copy the balance display.")] } },
    { id: `light${i}`, title: "Light the burner", how: "Light the wick and put it under the can.", action: { type: "tap", item: "burner", label: "Light it" }, apply: (s) => ({ ...s, lit: true, prog: 0 }) },
    { id: `burn${i}`, title: "Heat the water", how: "Stir the water gently with the thermometer while it warms.", action: { type: "wait", label: "Heat the water", minutes: 0 }, tick: (s, sec) => ({ ...s, prog: Math.min(1, s.prog + sec * 0.15) }), finished: (s) => s.prog >= 1 },
    { id: `out${i}`, title: "Put the flame out", how: "Put the cap on the burner straight away.", action: { type: "tap", item: "burner", label: "Put the flame out" }, apply: (s) => ({ ...s, lit: false }) },
    { id: `b${i}`, title: "Read the highest temperature and the new mass", how: "The temperature may keep rising a little after the flame is out — record the highest.", magnify: "can",
      action: { type: "record", fields: [numField<Fe>(`Tb${i}`, "Final temperature", "°C", (s) => round(s.T0 + dT(s, i), 1), within(0.5), "Read where the red liquid stops.", 1), numField<Fe>(`mb${i}`, "Mass of burner + fuel", "g", (s) => round(s.m0[i] - s.burnt[i], 2), within(0.01), "Copy the balance display.")] } },
    { id: `q${i}`, title: "Work out the energy per gram", how: "Energy (J) = 100 g × 4.18 J/g/°C × temperature rise; divide by 1000 for kJ. Then divide by the mass of fuel burnt (in g).",
      action: { type: "record", fields: [
        numField<Fe>(`q${i}`, "Energy to the water", "kJ", (_s, v) => (100 * 4.18 * (got(v, `Tb${i}`) - got(v, `Ta${i}`))) / 1000, within(0.05, 0.04), "100 × 4.18 × (final − starting temperature), ÷ 1000 to get kJ.", 2),
        numField<Fe>(`E${i}`, `Energy per gram of ${f.n}`, "kJ/g", (_s, v) => got(v, `q${i}`) / (got(v, `ma${i}`) - got(v, `mb${i}`)), within(0.3, 0.06), "Energy in kJ ÷ mass of fuel burnt (g).", 1)] } },
  ]).concat([
    { id: "cmp", group: "Conclusion", title: "Compare the fuels", how: "Look at both results.",
      action: { type: "record", fields: [
        pickField<Fe>("more", "More energy per gram from", ["propan-1-ol", "ethanol"], (_s, v) => (got(v, "E1") > got(v, "E0") ? "propan-1-ol" : "ethanol"), "Which of your two results is bigger?"),
        pickField<Fe>("low", "Your values are lower than the data book (ethanol 29.7 kJ/g) mainly because", ["heat is lost to the surroundings", "the thermometer was faulty", "the fuel doesn't burn"], "heat is lost to the surroundings", "Where does the rest of the energy go?"),
      ] } },
  ] as Step<Fe>[]),
  results: (_s, v) => [{ title: "Results", columns: ["", "Ethanol", "Propan-1-ol"], rows: [["Start temp / °C", v.Ta0 ?? "—", v.Ta1 ?? "—"], ["Final temp / °C", v.Tb0 ?? "—", v.Tb1 ?? "—"], ["Mass burnt / g", fix(got(v, "ma0", 0) - got(v, "mb0", 0), 2), fix(got(v, "ma1", 0) - got(v, "mb1", 0), 2)], ["Energy / kJ", v.q0 ?? "—", v.q1 ?? "—"], ["Energy per gram / kJ/g", v.E0 ?? "—", v.E1 ?? "—"]] }],
  conclusion: (_s, v) => `You found ${v.E0 ?? "…"} kJ/g for ethanol and ${v.E1 ?? "…"} kJ/g for propan-1-ol. The data-book values (29.7 and 33.6 kJ/g) are higher because much of the heat escapes to the air and the can, and the burning isn't complete. Longer-chain alcohols release more energy per gram.`,
};

// ── Solubility of potassium nitrate ───────────────────────────────────────
type So = { noise: number[]; i: number; T: number };
const SOL_M = [4.5, 6.5, 9.0, 12.5, 16.0]; // g of KNO₃ in 10 g of water
const solTc = (s: So, i: number) => round(20 + Math.log((SOL_M[i] * 10) / 31.6) / 0.028 + s.noise[i], 1);
export const solubility: Practical<So> = {
  slug: "solubility", title: "Solubility curve of potassium nitrate", subject: "chemistry",
  aim: "Find the temperature at which crystals first appear in five solutions of different strengths, and plot a solubility curve.",
  safety: ["Wear eye protection — potassium nitrate is an oxidiser.", "Hot water scalds: handle the tubes with a holder."],
  init: (r) => ({ noise: SOL_M.map(() => between(r, -0.8, 0.8, 1)), i: 0, T: 85 }),
  layout: (s) => [
    { id: "rack", kind: "rack", x: 520, y: BENCH, label: "KNO₃ in 10 g of water", props: { tubes: [{ label: `${SOL_M[s.i]} g`, level: 0.5, colour: "#F1F5F9", ...(s.T <= solTc(s, s.i) ? { ppt: "#E5E7EB" } : {}) }] } },
    { id: "therm", kind: "thermo-beaker", x: 900, y: BENCH, label: "Thermometer in the cooling solution", props: { T: s.T } },
  ],
  steps: SOL_M.flatMap((M, i): Step<So>[] => [
    { id: `cool${i}`, group: i === 0 ? "Find where crystals appear" : undefined, title: `Let the ${M} g solution cool from 85 °C`, how: "Everything has dissolved at 85 °C. Stir gently and watch for the first crystals as it cools.", action: { type: "wait", label: "Let it cool", minutes: 0 },
      apply: (s) => ({ ...s, i, T: 85 }), tick: (s, sec) => ({ ...s, T: round(Math.max(solTc(s, i), s.T - sec * 14), 2) }), finished: (s) => s.T <= solTc(s, i) + 1e-9, note: () => "Crystals have just appeared!" },
    { id: `T${i}`, title: `Record the temperature the crystals appeared (${M} g)`, how: "Read the thermometer at the moment the first crystals showed.", magnify: "therm",
      action: { type: "record", fields: [numField<So>(`Tc${i}`, `${M} g crystallises at`, "°C", (s) => solTc(s, i), within(1.5), "Read the thermometer when the solution first goes cloudy.", 1)] } },
  ]).concat([
    { id: "why", group: "Conclusion", title: "What does the curve show?", how: "Look at the graph.",
      action: { type: "record", fields: [
        pickField<So>("trend", "As the temperature rises, the solubility of potassium nitrate", ["increases", "decreases", "stays the same"], "increases", "More dissolves in hot water."),
        pickField<So>("sat", "Crystals appear when the solution becomes", ["saturated as it cools", "dilute", "acidic"], "saturated as it cools", "It can no longer hold all the dissolved solid."),
      ] } },
  ] as Step<So>[]),
  results: (_s, v) => [{ title: "Results", columns: ["KNO₃ in 10 g water / g", "Solubility / g per 100 g water", "Crystals at / °C"], rows: SOL_M.map((M, i) => [String(M), String(M * 10), v[`Tc${i}`] ?? "—"]) }],
  graph: (_s, v) => { const points = SOL_M.map((M, i) => [got(v, `Tc${i}`), M * 10] as [number, number]).filter((p) => Number.isFinite(p[0])); return points.length ? { title: "Solubility of potassium nitrate", x: "temperature / °C", y: "solubility / g per 100 g water", points } : null; },
  conclusion: () => "The solubility of potassium nitrate rises steeply with temperature — from about 45 g per 100 g of water at 33 °C to 160 g at 78 °C. A solution is saturated at the temperature where crystals first form, so each tube gives one point on the solubility curve.",
};

export const IGCSE_CHEMISTRY: Practical[] = [displacement, gasTests, rusting, fuelEnergy, solubility];
