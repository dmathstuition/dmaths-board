import { test, expect } from "@playwright/test";
import { SID, agree, classServer, realtimeHub } from "./helpers";

// The IGCSE practicals: each is opened in the laboratory and done right through
// ("Do this step for me"), ending on the results.
const SHOTS = process.env.LAB_SHOTS; // a folder: a screenshot of each bench part-way and at the end
const TILES = [
  "Density of a Liquid", "Resistors in Series and Parallel", "Absorbing Radiation: Matt Black or Shiny", "A Thermistor: Resistance and Temperature",
  "Displacement: Metals in Copper Sulfate", "Testing for Gases", "Rusting: What Does Iron Need?", "Energy from Fuels", "Solubility Curve of Potassium Nitrate",
  "The Law of Reflection: A Plane Mirror", "Specific Latent Heat of Fusion of Ice", "Motion Down a Ramp: Speed and Acceleration", "Energy in Food: Burning a Peanut", "Catalase: Liver and Hydrogen Peroxide", "Vitamin C in Fruit Juice", "Diffusion in Agar Cubes", "Amylase and pH", "Germination: What Do Seeds Need?",
];

for (const tile of TILES) {
  test(`IGCSE practical: ${tile}`, async ({ browser }) => {
    test.setTimeout(180_000);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await realtimeHub().attach(ctx, "teacher");
    await classServer().attach(ctx, "teacher");
    const p = await ctx.newPage();
    await p.goto(`/e2e-host?id=${SID}`, { waitUntil: "networkidle" });
    await agree(p);
    await p.getByRole("button", { name: "Laboratory" }).click();
    const lab = p.getByRole("dialog", { name: "Laboratory" });
    await lab.getByPlaceholder(/Search/).fill(tile.split(/[:,]| and | - /)[0].split(" ").slice(0, 2).join(" "));
    await lab.getByRole("button", { name: tile, exact: true }).click();
    const bench = lab.getByRole("group", { name: /Lab bench/ });
    await expect(bench).toBeVisible({ timeout: 30_000 });
    const name = tile.replace(/\W+/g, "-");
    let shot = 0;
    for (let i = 0; i < 80 && !(await lab.getByText("✓ Practical complete").isVisible()); i++) {
      if (SHOTS && (i === 3 || i === 7)) { await p.waitForTimeout(400); await bench.screenshot({ path: `${SHOTS}/${name}-${++shot}.png` }); }
      const doIt = lab.getByRole("button", { name: "Do this step for me" }), show = lab.getByRole("button", { name: "Show me the answer" });
      // A step that is still animating can change under us: try one, then the other.
      if (await doIt.isVisible() && await doIt.click({ timeout: 4000 }).then(() => true, () => false)) { /* done */ }
      else if (await show.isVisible()) await show.click({ timeout: 4000 }).catch(() => {});
      await p.waitForTimeout(600);
    }
    await expect(lab.getByText("✓ Practical complete")).toBeVisible();
    if (SHOTS) await lab.screenshot({ path: `${SHOTS}/${name}-done.png` });
  });
}
