// IGCSE physics practicals (Cambridge 0625 / Edexcel / AQA style), on the lab bench:
// density of a liquid, resistors in series and parallel, absorbing radiation, and a thermistor.
import { BENCH, SHELF, between, fitLine, fix, round, type Practical, type Step } from "@/lib/lab/bench/types";
import { got, numField, pickField, within } from "@/lib/lab/bench/igcseKit";

// ── Density of a liquid ────────────────────────────────────────────────────
type Dl = { rho: number; V: number; m0: number; where: "bench" | "balance"; poured: boolean };
const liquidMass = (s: Dl) => round(s.rho * s.V, 2);
export const densityLiquid: Practical<Dl> = {
  slug: "density-liquid", title: "Density of a liquid", subject: "physics",
  aim: "Find the density of a liquid by weighing a measuring cylinder empty and with the liquid in it, and reading the volume.",
  safety: ["Pour carefully and mop up spills at once.", "Stand the measuring cylinder on the balance gently — it tips easily."],
  init: (r) => ({ rho: between(r, 0.78, 1.28, 2), V: [25, 30, 35, 40][Math.floor(r() * 4)], m0: between(r, 38, 52, 2), where: "bench", poured: false }),
  layout: (s) => [
    { id: "liquid", kind: "bottle", x: 230, y: SHELF, label: "Liquid X", props: { liquid: "#FDE68A", text: "Liquid X", cap: "#B45309" } },
    { id: "balance", kind: "balance", x: 640, y: BENCH, label: "Balance", props: { reading: s.where === "balance" ? round(s.m0 + (s.poured ? liquidMass(s) : 0), 2) : 0 } },
    { id: "cyl", kind: "measuring-cylinder", x: s.where === "balance" ? 640 : 980, y: s.where === "balance" ? BENCH - 52 : BENCH, z: 3, label: "Measuring cylinder", props: { vol: s.poured ? s.V : 0, liquid: "#FDE68A" } },
  ],
  steps: [
    { id: "on", group: "Mass of the empty cylinder", title: "Put the empty measuring cylinder on the balance", how: "Drag the measuring cylinder onto the balance.", action: { type: "drag", item: "cyl", onto: "balance" }, apply: (s) => ({ ...s, where: "balance" }) },
    { id: "m0", title: "Record its mass", how: "Copy the balance reading.", magnify: "balance",
      action: { type: "record", fields: [numField<Dl>("m0", "Mass of empty cylinder", "g", (s) => s.m0, within(0.01), "Copy the balance display.")] } },
    { id: "pour", group: "The liquid", title: "Pour the liquid into the cylinder", how: "Drag liquid X onto the measuring cylinder.", action: { type: "drag", item: "liquid", onto: "cyl", pour: true }, apply: (s) => ({ ...s, poured: true }) },
    { id: "V", title: "Read the volume", how: "Read the bottom of the meniscus at eye level.", magnify: "cyl",
      action: { type: "record", fields: [numField<Dl>("V", "Volume of liquid", "cm³", (s) => s.V, within(0.5), "Read the bottom of the meniscus — look straight at the scale.", 0)] } },
    { id: "m1", title: "Record the new mass", how: "Copy the balance reading again — it now includes the liquid.", magnify: "balance",
      action: { type: "record", fields: [numField<Dl>("m1", "Mass of cylinder + liquid", "g", (s) => round(s.m0 + liquidMass(s), 2), within(0.01), "Copy the balance display.")] } },
    { id: "ml", group: "Calculate", title: "Work out the mass of the liquid", how: "Mass of liquid = mass with liquid − mass of empty cylinder.",
      action: { type: "record", fields: [numField<Dl>("ml", "Mass of liquid", "g", (_s, v) => got(v, "m1") - got(v, "m0"), within(0.05), "Take the empty mass from the full mass.")] } },
    { id: "rho", title: "Work out the density", how: "Density = mass ÷ volume.",
      action: { type: "record", fields: [numField<Dl>("rho", "Density of liquid X", "g/cm³", (_s, v) => got(v, "ml") / got(v, "V"), within(0.01, 0.03), "Divide the mass of the liquid by its volume.")] } },
    { id: "float", group: "Conclusion", title: "Would liquid X float on water?", how: "Water's density is 1.0 g/cm³.",
      action: { type: "record", fields: [pickField<Dl>("float", "Liquid X would", ["float on water (less dense)", "sink in water (more dense)"], (s) => (s.rho < 1 ? "float on water (less dense)" : "sink in water (more dense)"), "Compare its density with 1.0 g/cm³.")] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["", "Value"], rows: [["Mass of empty cylinder / g", v.m0 ?? "—"], ["Volume of liquid / cm³", v.V ?? "—"], ["Mass of cylinder + liquid / g", v.m1 ?? "—"], ["Mass of liquid / g", v.ml ?? "—"], ["Density / g cm⁻³", v.rho ?? "—"]] }],
  conclusion: (s, v) => `The density of liquid X is ${v.rho ?? "…"} g/cm³ (true value ${fix(s.rho, 2)} g/cm³), so it ${s.rho < 1 ? "floats on" : "sinks in"} water. Reading the meniscus at eye level, and weighing both times on the same balance, keeps the readings accurate.`,
};

// ── Resistors in series and in parallel ───────────────────────────────────
type Sp = { R1: number; R2: number; mode: 0 | 1 | 2 };
const VS = 3;
const Rtot = (s: Sp, mode: 1 | 2) => (mode === 1 ? s.R1 + s.R2 : (s.R1 * s.R2) / (s.R1 + s.R2));
const Iof = (s: Sp, mode: 1 | 2) => round(VS / Rtot(s, mode), 2);
export const seriesParallel: Practical<Sp> = {
  slug: "series-parallel", title: "Resistors in series and in parallel", subject: "physics",
  aim: "Connect two resistors in series and then in parallel, measure the current and p.d., and work out the total resistance each time.",
  safety: ["Switch the supply off while you change the circuit.", "Keep the p.d. low (3.0 V) so the resistors don't get hot."],
  init: (r) => ({ R1: [10, 12, 15][Math.floor(r() * 3)], R2: [15, 20, 22][Math.floor(r() * 3)], mode: 0 }),
  layout: (s) => [
    { id: "psu", kind: "power-supply", x: 200, y: BENCH, label: "Power supply (3.0 V)", props: { on: s.mode > 0, volts: s.mode > 0 ? VS : 0 } },
    { id: "r1", kind: "resistor", x: 470, y: BENCH, label: `R₁ = ${s.R1} Ω` },
    { id: "r2", kind: "resistor", x: 660, y: BENCH, label: `R₂ = ${s.R2} Ω` },
    { id: "amm", kind: "dial-meter", x: 920, y: BENCH, label: "Ammeter", props: { value: s.mode ? Iof(s, s.mode) : 0, max: 1, unit: "A", major: 0.1, minor: 0.02, every: 0.2 } },
    { id: "volt", kind: "dial-meter", x: 1170, y: BENCH, label: "Voltmeter", props: { value: s.mode ? VS : 0, max: 5, unit: "V", major: 0.5, minor: 0.1, every: 1 } },
  ],
  steps: [
    { id: "ser", group: "In series", title: "Connect R₁ and R₂ in series, and switch on", how: "One after the other in a single loop, with the ammeter in line and the voltmeter across the pair.", action: { type: "tap", item: "psu", label: "Switch on (series)" }, apply: (s) => ({ ...s, mode: 1 }) },
    { id: "I1", title: "Read the ammeter and voltmeter", how: "Read both scales carefully.", magnify: "amm",
      action: { type: "record", fields: [numField<Sp>("I1", "Current", "A", (s) => Iof(s, 1), within(0.02), "Read where the pointer is on the ammeter scale.")] } },
    { id: "V1", title: "Read the voltmeter", how: "The p.d. across both resistors.", magnify: "volt",
      action: { type: "record", fields: [numField<Sp>("V1", "p.d.", "V", () => VS, within(0.1), "Read the voltmeter scale.", 1)] } },
    { id: "Rs", title: "Work out the total resistance", how: "R = V ÷ I.",
      action: { type: "record", fields: [numField<Sp>("Rs", "Total resistance (series)", "Ω", (_s, v) => got(v, "V1") / got(v, "I1"), within(0.3, 0.06), "Divide the p.d. by the current.", 1)] } },
    { id: "par", group: "In parallel", title: "Now connect them in parallel", how: "Each resistor on its own branch between the same two points. The voltmeter stays across the supply.", action: { type: "tap", item: "psu", label: "Switch on (parallel)" }, apply: (s) => ({ ...s, mode: 2 }) },
    { id: "I2", title: "Read the ammeter", how: "The current from the supply is now bigger.", magnify: "amm",
      action: { type: "record", fields: [numField<Sp>("I2", "Current", "A", (s) => Iof(s, 2), within(0.02), "Read where the pointer is on the ammeter scale.")] } },
    { id: "Rp", title: "Work out the total resistance", how: "R = V ÷ I, with the same 3.0 V.",
      action: { type: "record", fields: [numField<Sp>("Rp", "Total resistance (parallel)", "Ω", (_s, v) => VS / got(v, "I2"), within(0.3, 0.06), "Divide 3.0 V by the current.", 1)] } },
    { id: "cmp", group: "Conclusion", title: "Compare with the single resistors", how: "Look at R₁, R₂ and your two totals.",
      action: { type: "record", fields: [
        pickField<Sp>("sr", "In series the total is", ["bigger than either resistor", "smaller than either resistor"], "bigger than either resistor", "Series resistances add up."),
        pickField<Sp>("pr", "In parallel the total is", ["bigger than either resistor", "smaller than either resistor"], "smaller than either resistor", "Current has two paths, so it's easier for it to flow."),
      ] } },
  ],
  results: (s, v) => [{ title: "Results", columns: ["Circuit", "Current / A", "p.d. / V", "Total R / Ω"], rows: [["Series", v.I1 ?? "—", v.V1 ?? "—", v.Rs ?? "—"], ["Parallel", v.I2 ?? "—", v.V1 ?? "—", v.Rp ?? "—"]].map((r) => r) }],
  conclusion: (s, v) => `In series R = R₁ + R₂ = ${s.R1 + s.R2} Ω (you found ${v.Rs ?? "…"} Ω). In parallel 1/R = 1/R₁ + 1/R₂, so R = ${fix(Rtot(s, 2), 1)} Ω (you found ${v.Rp ?? "…"} Ω) — smaller than either resistor, because the current has two paths.`,
};

// ── Absorbing radiation: matt black or shiny ──────────────────────────────
type Rc = { rise: [number, number]; on: boolean; min: number };
const tempAt = (s: Rc, i: 0 | 1, min = s.min) => round(20 + (s.rise[i] * (1 - Math.exp(-min / 6))) / (1 - Math.exp(-10 / 6)), 1);
export const radiation: Practical<Rc> = {
  slug: "radiation-cans", title: "Absorbing radiation: matt black or shiny", subject: "physics",
  aim: "Place a matt black can and a shiny can the same distance from a heater and find which surface absorbs infrared radiation faster.",
  safety: ["The lamp gets hot — don't touch it.", "Keep water away from the electrical equipment."],
  init: (r) => ({ rise: [between(r, 12, 16, 1), between(r, 4, 6.5, 1)], on: false, min: 0 }),
  layout: (s) => [
    { id: "black", kind: "thermo-beaker", x: 420, y: BENCH, label: "Matt black can (water)", props: { T: tempAt(s, 0) } },
    { id: "lamp", kind: "lamp", x: 720, y: BENCH, label: "Heater lamp", props: { on: s.on } },
    { id: "shiny", kind: "thermo-beaker", x: 1020, y: BENCH, label: "Shiny can (water)", props: { T: tempAt(s, 1) } },
    { id: "watch", kind: "stopwatch", x: 1260, y: SHELF, label: "Stopwatch", props: { t: s.min * 60 } },
  ],
  steps: [
    { id: "T0", group: "Start", title: "Read both starting temperatures", how: "Both cans hold 100 cm³ of water at room temperature, the same distance from the lamp.", magnify: "black",
      action: { type: "record", fields: [numField<Rc>("Tb0", "Black can at start", "°C", () => 20, within(0.5), "Read the thermometer in the black can.", 1), numField<Rc>("Ts0", "Shiny can at start", "°C", () => 20, within(0.5), "Read the thermometer in the shiny can.", 1)] } },
    { id: "on", title: "Switch the lamp on", how: "The lamp shines on both cans equally.", action: { type: "tap", item: "lamp", label: "Switch on" }, apply: (s) => ({ ...s, on: true, min: 0 }) },
    { id: "wait", title: "Leave them for 10 minutes", how: "Stir each can gently now and then.", action: { type: "wait", label: "Wait 10 minutes", minutes: 10 },
      tick: (s, sec) => ({ ...s, min: Math.min(10, s.min + sec * 3) }), finished: (s) => s.min >= 10, note: () => "The black can's water is clearly warmer." },
    { id: "Tb", group: "After 10 minutes", title: "Read the black can's temperature", how: "Read the thermometer to the nearest 0.5 °C.", magnify: "black",
      action: { type: "record", fields: [numField<Rc>("Tb", "Black can", "°C", (s) => tempAt(s, 0, 10), within(0.5), "Read where the red liquid stops.", 1)] } },
    { id: "Ts", title: "Read the shiny can's temperature", how: "Read the thermometer to the nearest 0.5 °C.", magnify: "shiny",
      action: { type: "record", fields: [numField<Rc>("Ts", "Shiny can", "°C", (s) => tempAt(s, 1, 10), within(0.5), "Read where the red liquid stops.", 1)] } },
    { id: "rise", title: "Work out each temperature rise", how: "Rise = final temperature − starting temperature.",
      action: { type: "record", fields: [numField<Rc>("db", "Black can rise", "°C", (_s, v) => got(v, "Tb") - got(v, "Tb0"), within(0.6), "Take the starting temperature from the final one.", 1), numField<Rc>("ds", "Shiny can rise", "°C", (_s, v) => got(v, "Ts") - got(v, "Ts0"), within(0.6), "Take the starting temperature from the final one.", 1)] } },
    { id: "why", group: "Conclusion", title: "Draw conclusions", how: "Think about which surface took in more energy.",
      action: { type: "record", fields: [
        pickField<Rc>("abs", "The better absorber of radiation is", ["the matt black surface", "the shiny surface"], "the matt black surface", "Which can got hotter?"),
        pickField<Rc>("emit", "Matt black surfaces are also better at", ["emitting (giving out) radiation", "reflecting radiation", "conducting heat"], "emitting (giving out) radiation", "Good absorbers are good emitters."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Can", "Start / °C", "After 10 min / °C", "Rise / °C"], rows: [["Matt black", v.Tb0 ?? "—", v.Tb ?? "—", v.db ?? "—"], ["Shiny", v.Ts0 ?? "—", v.Ts ?? "—", v.ds ?? "—"]] }],
  conclusion: () => "The matt black can warmed up much more than the shiny one: matt black surfaces are good absorbers of infrared radiation (and good emitters), while shiny surfaces are poor absorbers because they reflect most of it.",
};

// ── A thermistor: resistance and temperature ──────────────────────────────
type Th = { R0: number; T: number; on: boolean };
const TH_T = [20, 40, 60, 80];
const thR = (s: Th, T = s.T) => round(s.R0 * Math.exp(2500 * (1 / (T + 273.15) - 1 / 293.15)), 1);
const thI = (s: Th, T = s.T) => round(3000 / thR(s, T), 1); // mA at 3.0 V
export const thermistor: Practical<Th> = {
  slug: "thermistor", title: "A thermistor: resistance and temperature", subject: "physics",
  aim: "Heat a thermistor in a water bath, measure the current at 3.0 V at four temperatures, and see how its resistance changes.",
  safety: ["Hot water scalds — be careful around the bath.", "Keep the electrical connections out of the water."],
  init: (r) => ({ R0: between(r, 180, 220, 0), T: 20, on: false }),
  layout: (s) => [
    { id: "psu", kind: "power-supply", x: 200, y: BENCH, label: "Power supply (3.0 V)", props: { on: s.on, volts: s.on ? 3 : 0 } },
    { id: "res", kind: "resistor", x: 470, y: BENCH, label: "Thermistor", z: 2 },
    { id: "bath", kind: "water-bath", x: 760, y: BENCH, label: "Water bath", props: { temp: s.T, on: s.T > 20 } },
    { id: "amm", kind: "dial-meter", x: 1100, y: BENCH, label: "Ammeter (mA)", props: { value: s.on ? thI(s) : 0, max: 100, unit: "mA", major: 10, minor: 2, every: 20 } },
  ],
  steps: [
    { id: "on", group: "Set up", title: "Switch on the 3.0 V supply", how: "The thermistor stands in the water bath, in series with the ammeter.", action: { type: "tap", item: "psu", label: "Switch on" }, apply: (s) => ({ ...s, on: true }) },
    ...TH_T.flatMap((T, i): Step<Th>[] => [
      { id: `T${i}`, group: i === 0 ? "Measure at four temperatures" : undefined, title: `Set the water bath to ${T} °C`, how: "Leave the thermistor in the water for a minute so it reaches the water's temperature.",
        action: { type: "set", item: "bath", label: "Water temperature", min: 20, max: 80, step: 20, unit: "°C", target: T, tolerance: 0, start: 20 }, apply: (s, v) => ({ ...s, T: v ?? T }) },
      { id: `I${i}`, title: `Read the current at ${T} °C`, how: "Read the ammeter in milliamps (mA). Switch off between readings if you can.", magnify: "amm",
        action: { type: "record", fields: [numField<Th>(`I${i}`, `Current at ${T} °C`, "mA", (s) => thI(s, T), within(2), "Read where the pointer is on the mA scale.", 1), numField<Th>(`R${i}`, `Resistance at ${T} °C`, "Ω", (_s, v) => 3000 / got(v, `I${i}`), within(2, 0.08), "R = V ÷ I: use 3.0 V and remember the current is in mA (÷ 1000).", 0)] } },
    ]),
    { id: "why", group: "Conclusion", title: "What did you find?", how: "Look at your results table.",
      action: { type: "record", fields: [
        pickField<Th>("trend", "As the temperature rises, the thermistor's resistance", ["falls", "rises", "stays the same"], "falls", "Compare the resistance at 20 °C and 80 °C."),
        pickField<Th>("use", "A thermistor like this can be used as", ["a temperature sensor", "a loudspeaker", "a lamp dimmer"], "a temperature sensor", "Its resistance depends on temperature."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Temperature / °C", "Current / mA", "Resistance / Ω"], rows: TH_T.map((T, i) => [String(T), v[`I${i}`] ?? "—", v[`R${i}`] ?? "—"]) }],
  graph: (_s, v) => { const points = TH_T.map((T, i) => [T, got(v, `R${i}`)] as [number, number]).filter((p) => Number.isFinite(p[1]) && p[1] > 0); return points.length ? { title: "Resistance against temperature", x: "temperature / °C", y: "resistance / Ω", points } : null; },
  conclusion: (s) => `The resistance of this (NTC) thermistor fell from about ${Math.round(thR(s, 20))} Ω at 20 °C to ${Math.round(thR(s, 80))} Ω at 80 °C: more charge carriers are freed as it warms, so more current flows. That makes it a good temperature sensor.`,
};

// ── The law of reflection: a ray and a plane mirror ───────────────────────
type Rl = { on: boolean; i: number; off: number[] };
const RL_I = [20, 30, 40, 50, 60];
const rAt = (s: Rl, i: number) => i + s.off[Math.max(0, RL_I.indexOf(i))];
const rlPts = (v: Record<string, string>) => RL_I.map((i, k) => [i, got(v, `r${k}`)] as [number, number]).filter((p) => Number.isFinite(p[1]));
export const reflection: Practical<Rl> = {
  slug: "reflection", title: "The law of reflection: a plane mirror", subject: "physics",
  aim: "Shine a ray at a plane mirror at different angles, measure the angle of reflection each time, and find the relationship with the angle of incidence.",
  safety: ["The ray box gets hot — hold it by its handle.", "Don't shine the ray into anyone's eyes."],
  init: (r) => ({ on: false, i: 0, off: RL_I.map(() => [-1, 0, 0, 0, 1][Math.floor(r() * 5)]) }),
  layout: (s) => [{ id: "sheet", kind: "mirror-sheet", x: 700, y: BENCH, label: "Ray box and plane mirror on paper — seen from above", props: { on: s.on, i: s.i, r: s.i ? rAt(s, s.i) : 0 } }],
  steps: [
    { id: "on", group: "Set up", title: "Switch on the ray box", how: "The mirror is drawn round on the paper, with a normal (the dashed line) at right angles to it where the ray will hit.", action: { type: "tap", item: "sheet", label: "Switch on the ray box" }, apply: (s) => ({ ...s, on: true, i: 20 }) },
    ...RL_I.flatMap((i, k): Step<Rl>[] => [
      { id: `i${k}`, group: k === 0 ? "Take readings" : undefined, title: `Set the angle of incidence to ${i}°`, how: "Turn the ray box so the incident ray makes this angle with the normal — measure from the normal, not from the mirror.",
        action: { type: "set", item: "sheet", label: "Angle of incidence", min: 0, max: 80, step: 1, unit: "°", target: i, tolerance: 0.5, start: 20 }, apply: (s, v) => ({ ...s, i: v ?? i }) },
      { id: `r${k}`, title: `Measure the angle of reflection (i = ${i}°)`, how: "Read the protractor where the reflected ray crosses it — the angle from the normal, to the nearest degree.", magnify: "sheet", magnifyAt: { x: 1180, y: 260 },
        action: { type: "record", fields: [numField<Rl>(`r${k}`, `Angle of reflection at ${i}°`, "°", (s) => rAt(s, i), within(1.5), "Measure from the normal (the dashed line), not from the mirror's surface.", 0)] } },
    ]),
    { id: "law", group: "Conclusion", title: "What do you find?", how: "Compare each i with its r.",
      action: { type: "record", fields: [
        pickField<Rl>("law", "The angle of reflection is", ["equal to the angle of incidence", "bigger than the angle of incidence", "smaller than the angle of incidence"], "equal to the angle of incidence", "Look down your two columns."),
        pickField<Rl>("plane", "The incident ray, the reflected ray and the normal", ["all lie in the same plane", "are at right angles to each other", "never meet"], "all lie in the same plane", "They are all flat on the paper."),
        pickField<Rl>("img", "The image in a plane mirror is", ["virtual, the same size, as far behind the mirror as the object is in front", "real and magnified", "upside down and smaller"], "virtual, the same size, as far behind the mirror as the object is in front", "You can't catch it on a screen."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Angle of incidence i / °", "Angle of reflection r / °"], rows: RL_I.map((i, k) => [String(i), v[`r${k}`] ?? "—"]) }],
  graph: (_s, v) => { const points = rlPts(v); return points.length ? { title: "Angle of reflection against angle of incidence", x: "i / °", y: "r / °", points, line: points.length > 1 ? [[0, 0], [70, 70]] : undefined } : null; },
  conclusion: () => "The angle of reflection equals the angle of incidence (r = i), both measured from the normal, and the incident ray, reflected ray and normal all lie in the same plane. Your points fall on the straight line r = i, apart from small reading errors.",
};

// ── Specific latent heat of fusion of ice ─────────────────────────────────
type Lh = { Lf: number; amb: number; on: boolean; min: number };
const LH_P = 50, LH_MIN = 5;
const meltedHeater = (s: Lh, min = s.min) => round((LH_P * min * 60) / s.Lf + s.amb * min, 1);
const meltedControl = (s: Lh, min = s.min) => round(s.amb * min, 1);
export const latentHeat: Practical<Lh> = {
  slug: "latent-heat", title: "Specific latent heat of fusion of ice", subject: "physics",
  aim: "Melt ice with an electric heater for five minutes, measure the water collected and the energy supplied, and find the specific latent heat of fusion of ice.",
  safety: ["Keep the electrical connections dry and away from the melted water.", "Switch the heater off before handling the funnel."],
  init: (r) => ({ Lf: between(r, 322, 346, 0), amb: between(r, 0.3, 0.7, 2), on: false, min: 0 }),
  layout: (s) => [
    { id: "psu", kind: "power-supply", x: 160, y: BENCH, label: "Power supply (50 W heater)", props: { on: s.on, volts: s.on ? 12 : 0 } },
    { id: "iceH", kind: "beaker", x: 430, y: BENCH, label: "Funnel: crushed ice + heater", props: { vol: 0, max: 250, sediment: "#BAE6FD" } },
    { id: "balH", kind: "balance", x: 690, y: BENCH, label: "Balance: water from the heater funnel", props: { reading: meltedHeater(s) } },
    { id: "iceC", kind: "beaker", x: 950, y: BENCH, label: "Control funnel: ice, no heater", props: { vol: 0, max: 250, sediment: "#BAE6FD" } },
    { id: "balC", kind: "balance", x: 1210, y: BENCH, label: "Balance: water from the control", props: { reading: meltedControl(s) } },
    { id: "joule", kind: "dial-meter", x: 560, y: SHELF, label: "Energy meter (kJ)", props: { value: round((LH_P * s.min * 60) / 1000, 2), max: 20, unit: "kJ", major: 2, minor: 0.5, every: 4 } },
    { id: "watch", kind: "stopwatch", x: 1230, y: SHELF, label: "Stopwatch", props: { t: s.min * 60 } },
  ],
  steps: [
    { id: "on", group: "Heat the ice", title: "Switch on the heater and start the stopwatch", how: "Both funnels hold the same amount of crushed ice at 0 °C. The control has no heater — it shows how much ice melts just from the warm room.", action: { type: "tap", item: "psu", label: "Switch on the heater" }, apply: (s) => ({ ...s, on: true, min: 0 }) },
    { id: "wait", title: "Leave it for 5 minutes", how: "Water drips from each funnel into its beaker.", action: { type: "wait", label: "Wait 5 minutes", minutes: LH_MIN }, tick: (s, sec) => ({ ...s, min: Math.min(LH_MIN, s.min + sec * 1.5) }), finished: (s) => s.min >= LH_MIN, note: () => "Much more water has come from the heated funnel." },
    { id: "off", title: "Switch the heater off", how: "Let the last drops fall, then read everything.", action: { type: "tap", item: "psu", label: "Switch off the heater" }, apply: (s) => ({ ...s, on: false }) },
    { id: "E", group: "Readings", title: "Read the energy meter", how: "Energy supplied = power × time (50 W × 300 s), shown in kilojoules.", magnify: "joule",
      action: { type: "record", fields: [numField<Lh>("E", "Energy supplied", "kJ", () => (LH_P * LH_MIN * 60) / 1000, within(0.3), "Read where the pointer is on the energy scale.", 1)] } },
    { id: "mH", title: "Weigh the water from the heated funnel", how: "Copy the balance reading.", magnify: "balH",
      action: { type: "record", fields: [numField<Lh>("mH", "Water (heater funnel)", "g", (s) => meltedHeater(s, LH_MIN), within(0.1), "Copy the balance display.", 1)] } },
    { id: "mC", title: "Weigh the water from the control funnel", how: "Copy the balance reading.", magnify: "balC",
      action: { type: "record", fields: [numField<Lh>("mC", "Water (control funnel)", "g", (s) => meltedControl(s, LH_MIN), within(0.1), "Copy the balance display.", 1)] } },
    { id: "m", group: "Calculate", title: "Work out the mass melted by the heater", how: "Subtract the control, which melted without the heater.",
      action: { type: "record", fields: [numField<Lh>("m", "Mass melted by the heater", "g", (_s, v) => got(v, "mH") - got(v, "mC"), within(0.15), "Heater funnel minus control funnel.", 1)] } },
    { id: "L", title: "Work out the specific latent heat of fusion", how: "L = energy ÷ mass, in joules per gram (multiply kJ by 1000).",
      action: { type: "record", fields: [numField<Lh>("L", "Specific latent heat of fusion", "J/g", (_s, v) => (got(v, "E") * 1000) / got(v, "m"), within(6, 0.04), "Energy in joules ÷ mass in grams.", 0)] } },
    { id: "why", group: "Conclusion", title: "Explain the method", how: "Think about what the control funnel is for.",
      action: { type: "record", fields: [
        pickField<Lh>("ctl", "The control funnel measures", ["ice that melts from the warm room, not the heater", "the heater's power", "the temperature of the ice"], "ice that melts from the warm room, not the heater", "It has no heater."),
        pickField<Lh>("lat", "Specific latent heat of fusion is the energy to", ["change 1 kg of ice at 0 °C into water at 0 °C", "raise 1 kg of water by 1 °C", "boil 1 kg of water"], "change 1 kg of ice at 0 °C into water at 0 °C", "The temperature doesn't change while the ice melts."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["", "Value"], rows: [["Energy supplied / kJ", v.E ?? "—"], ["Water, heater funnel / g", v.mH ?? "—"], ["Water, control funnel / g", v.mC ?? "—"], ["Mass melted by heater / g", v.m ?? "—"], ["Latent heat L / J per g", v.L ?? "—"]] }],
  conclusion: (s, v) => `The specific latent heat of fusion of ice came out as ${v.L ?? "…"} J/g (true value ${fix(s.Lf, 0)} J/g, about 334 J/g in the data book). The energy breaks the bonds holding the ice together, so the temperature stays at 0 °C while it melts. Results can be a little off because heat also comes in from the room (the control corrects for this).`,
};

// ── Motion down a ramp: speed and acceleration ────────────────────────────
type Rm = { a: number; noise: number[]; d: number; prog: number };
const RM_D = [20, 40, 60, 80, 100];
const rmT = (s: Rm, d: number) => round(Math.sqrt((2 * d) / 100 / s.a) + s.noise[Math.max(0, RM_D.indexOf(d))], 2);
const rmPts = (v: Record<string, string>) => RM_D.map((d, k) => [got(v, `t${k}`) ** 2, d / 100] as [number, number]).filter((p) => Number.isFinite(p[0]) && p[0] > 0);
export const rampMotion: Practical<Rm> = {
  slug: "ramp-motion", title: "Motion down a ramp: speed and acceleration", subject: "physics",
  aim: "Release a trolley from rest at five distances up a ramp, time it to the light gate, and find its average speed and acceleration.",
  safety: ["Catch the trolley at the bottom — it can fall off the bench.", "Keep fingers clear of the wheels."],
  init: (r) => ({ a: between(r, 0.42, 0.62, 3), noise: RM_D.map(() => between(r, -0.03, 0.03, 2)), d: 20, prog: 0 }),
  layout: (s) => [
    { id: "ramp", kind: "ramp", x: 640, y: BENCH, label: "Ramp, trolley and light gate", props: { d: s.d, prog: s.prog } },
    { id: "watch", kind: "stopwatch", x: 1240, y: SHELF, label: "Light-gate timer", props: { t: s.prog * rmT(s, s.d) } },
  ],
  steps: [
    ...RM_D.flatMap((d, k): Step<Rm>[] => [
      { id: `d${k}`, group: k === 0 ? "Time the trolley" : undefined, title: `Place the trolley ${d} cm from the light gate`, how: "Measure along the ramp with the metre rule. Hold the trolley still.",
        action: { type: "set", item: "ramp", label: "Starting distance", min: 20, max: 100, step: 20, unit: "cm", target: d, tolerance: 0, start: 20 }, apply: (s, v) => ({ ...s, d: v ?? d, prog: 0 }) },
      { id: `go${k}`, title: "Release it — don't push", how: "Let go cleanly, so it starts from rest. The timer starts when it is released and stops at the gate.", action: { type: "wait", label: "Release the trolley", minutes: 0 },
        apply: (s) => ({ ...s, prog: 0 }), tick: (s, sec) => ({ ...s, prog: Math.min(1, s.prog + sec * 0.4) }), finished: (s) => s.prog >= 1 },
      { id: `t${k}`, title: `Record the time for ${d} cm`, how: "Read the timer, to the nearest 0.01 s.", magnify: "watch",
        action: { type: "record", fields: [numField<Rm>(`t${k}`, `Time for ${d} cm`, "s", (s) => rmT(s, d), within(0.05), "Read the timer display.", 2)] } },
    ]),
    { id: "v", group: "Calculate", title: "Work out the average speed over the whole 100 cm", how: "Average speed = distance ÷ time, in m/s (100 cm = 1.00 m).",
      action: { type: "record", fields: [numField<Rm>("v", "Average speed over 100 cm", "m/s", (_s, v) => 1 / got(v, "t4"), within(0.02, 0.05), "Distance in metres ÷ the time for 100 cm.", 2)] } },
    { id: "a", title: "Work out the acceleration", how: "From rest, s = ½at², so a = 2s ÷ t². Use the 100 cm run, or the gradient of s against t².",
      action: { type: "record", fields: [numField<Rm>("a", "Acceleration", "m/s²", (_s, v) => { const pts = rmPts(v); return pts.length > 1 ? 2 * fitLine(pts, true).m : NaN; }, within(0.03, 0.12), "a = 2s ÷ t² (s in metres). Using all your runs: 2 × the gradient of s against t².", 2)] } },
    { id: "why", group: "Conclusion", title: "What does the trolley do?", how: "Think about the speed as it moves.",
      action: { type: "record", fields: [
        pickField<Rm>("acc", "Going down the ramp the trolley's speed", ["increases steadily (it accelerates)", "stays constant", "decreases"], "increases steadily (it accelerates)", "It takes less and less time per 20 cm."),
        pickField<Rm>("fair", "To make the timing more accurate you should", ["repeat each run and take the mean", "push the trolley harder", "use a longer ramp only"], "repeat each run and take the mean", "Repeats reduce the effect of random errors."),
      ] } },
  ],
  results: (_s, v) => [{ title: "Results", columns: ["Distance s / m", "Time t / s", "t² / s²"], rows: RM_D.map((d, k) => { const t = got(v, `t${k}`); return [fix(d / 100, 2), Number.isFinite(t) ? fix(t, 2) : "—", Number.isFinite(t) ? fix(t * t, 2) : "—"]; }) }],
  graph: (_s, v) => { const points = rmPts(v); if (!points.length) return null; const { m } = fitLine(points, true), x = Math.max(...points.map((p) => p[0])); return { title: "Distance against time squared", x: "t² / s²", y: "distance s / m", points, line: points.length > 1 ? [[0, 0], [x, x * m]] : undefined }; },
  conclusion: (s, v) => `The trolley speeds up steadily: the time for each extra 20 cm gets shorter. Starting from rest, s = ½at², so s against t² is a straight line through the origin with gradient a/2. Its acceleration was ${v.a ?? "…"} m/s² (true value ${fix(s.a, 2)} m/s²). A steeper ramp would give a bigger acceleration.`,
};

export const IGCSE_PHYSICS: Practical[] = [densityLiquid, seriesParallel, radiation, thermistor, reflection, latentHeat, rampMotion];
