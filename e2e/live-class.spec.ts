import { test, expect, type Browser } from "@playwright/test";
import { GID, SID, agree, classServer, ink, realtimeHub, scribble, within, type Net } from "./helpers";

// A teacher and a learner in one class, in two separate browsers. Whatever the
// network does, writing must reach the other side:
//   normal        — the live connection works
//   drop          — 60% of the learner's live messages are lost
//   learner-dead  — the learner's live connection is refused (backup route + saved board)
//   teacher-dead  — the teacher's live connection is refused
async function openClass(browser: Browser, net: Net) {
  const hub = realtimeHub(net), server = classServer();
  const open = async (who: "teacher" | "learner") => {
    const ctx = await browser.newContext();
    await hub.attach(ctx, who);
    await server.attach(ctx, who);
    const page = await ctx.newPage();
    await page.goto(who === "teacher" ? `/e2e-host?id=${SID}` : `/class/${SID}`, { waitUntil: "networkidle" });
    await agree(page);
    return page;
  };
  const teacher = await open("teacher"), learner = await open("learner");
  await expect(teacher.locator("canvas").first()).toBeVisible();
  await expect(learner.locator("canvas").first()).toBeVisible();
  await teacher.waitForTimeout(2000);
  return { teacher, learner, hub, server };
}

for (const net of ["normal", "drop", "learner-dead", "teacher-dead"] as const) {
  test(`writing reaches both sides (${net})`, async ({ browser }) => {
    const { teacher, learner, hub, server } = await openClass(browser, net);

    // The learner writes; the teacher must see it.
    const teacherBefore = await ink(teacher);
    await scribble(learner, 3, 120);
    const written = await ink(learner);
    expect(written).toBeGreaterThan(300);
    const up = await within(25, async () => (await ink(teacher)) - teacherBefore > written * 0.6);
    expect(up, `learner → teacher never arrived (relayed ${hub.stats.relayed}, dropped ${hub.stats.dropped}, backup posts ${server.stats.backupPosts})`).toBeGreaterThanOrEqual(0);

    // The teacher writes; the learner must see it.
    const learnerBefore = await ink(learner);
    await scribble(teacher, 1, 260);
    const down = await within(25, async () => (await ink(learner)) - learnerBefore > 300);
    expect(down, "teacher → learner never arrived").toBeGreaterThanOrEqual(0);

    test.info().annotations.push({ type: "timing", description: `learner→teacher ${up}s, teacher→learner ${down}s` });
    if (net === "normal") expect(up).toBeLessThan(5);
  });
}

// A learner on the full-screen board (how phones always show it) raises a
// hand; the teacher sees it and lowers it, and the learner's hand comes down.
test("a learner can raise a hand from the full-screen board", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  await learner.getByRole("button", { name: "Full screen" }).click();
  await learner.getByRole("button", { name: "Raise my hand" }).click();
  await expect(learner.getByRole("button", { name: "Lower my hand" })).toBeVisible();
  await expect(learner.getByText(/Your hand is up/).first()).toBeVisible();
  // The teacher sees it straight away (the live ping), not only on the next poll.
  await expect(teacher.getByRole("button", { name: /Lower Emmanuel's hand/ }).first()).toBeVisible({ timeout: 4000 });
  await teacher.getByRole("button", { name: /Lower Emmanuel's hand/ }).first().click();
  await expect(learner.getByRole("button", { name: "Raise my hand" })).toBeVisible({ timeout: 12_000 });
});

test("a learner is told when their hand couldn't go up", async ({ browser }) => {
  const { learner } = await openClass(browser, "normal");
  await learner.context().route("**/api/live-sessions", (r) =>
    r.request().method() === "POST" ? r.fulfill({ status: 409, json: { error: "This class has ended." } }) : r.fallback());
  await learner.getByRole("button", { name: "Raise my hand" }).click();
  await expect(learner.getByText(/Couldn.t raise your hand: This class has ended/).first()).toBeVisible();
  await expect(learner.getByRole("button", { name: "Raise my hand" })).toBeVisible();
});

// "Got it / I'm lost": the teacher sees who is following.
test("learners tell the teacher they've got it or are lost", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  await learner.getByRole("button", { name: /Got it/ }).click();
  await expect(teacher.getByRole("button", { name: /1 got it, 0 lost/ })).toBeVisible({ timeout: 10_000 });
  await learner.getByRole("button", { name: /I'm lost/ }).click();
  await expect(teacher.getByRole("button", { name: /0 got it, 1 lost/ })).toBeVisible({ timeout: 10_000 });
  await teacher.getByRole("button", { name: /0 got it, 1 lost/ }).click();
  await expect(teacher.getByRole("dialog", { name: "Who is following" }).getByText("Emmanuel")).toBeVisible();
  await teacher.getByRole("button", { name: "Clear all" }).click();
  await expect(learner.getByRole("button", { name: /I'm lost/ })).toHaveAttribute("aria-pressed", "false", { timeout: 10_000 });
});

test("a quick poll: learners vote, the teacher sees the count and can show the results", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  await teacher.getByRole("button", { name: "Quick poll" }).click();
  await teacher.getByPlaceholder(/Is 0.5 the same/).fill("Is 0.5 the same as a half?");
  await teacher.getByRole("button", { name: "Ask the class" }).click();
  const card = learner.getByRole("dialog", { name: "Quick poll" });
  await expect(card.getByText("Is 0.5 the same as a half?")).toBeVisible({ timeout: 10_000 });
  await card.getByRole("button", { name: "Yes" }).click();
  await expect(teacher.getByText(/1 of 1 voted/)).toBeVisible({ timeout: 10_000 });
  await teacher.getByRole("button", { name: "Show results to class" }).click();
  await expect(card.getByText("Yes (you)")).toBeVisible({ timeout: 10_000 });
  await teacher.getByRole("button", { name: "End", exact: true }).click();
  await expect(card).toHaveCount(0, { timeout: 10_000 });
});

test("group boards: a group draws together and the teacher brings it to the main board", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  await teacher.getByRole("button", { name: "Group boards" }).click();
  await teacher.getByPlaceholder(/three shapes/).fill("Draw a square");
  await teacher.getByRole("button", { name: "Start groups" }).click();
  const pad = learner.getByRole("img", { name: /Your group's board/ });
  await expect(pad).toBeVisible({ timeout: 10_000 });
  await expect(learner.getByText("Draw a square")).toBeVisible();
  const b = (await pad.boundingBox())!;
  await learner.mouse.move(b.x + b.width * 0.3, b.y + b.height * 0.3);
  await learner.mouse.down();
  for (const [x, y] of [[0.6, 0.3], [0.6, 0.7], [0.3, 0.7], [0.3, 0.3]]) await learner.mouse.move(b.x + b.width * x, b.y + b.height * y, { steps: 6 });
  await learner.mouse.up();
  // The teacher brings that group's work onto a new page of the main board.
  const card = teacher.locator("div.ring-2", { hasText: "Emmanuel" });
  await within(15, async () => {
    await card.getByRole("button", { name: "To main board" }).click();
    return (await teacher.getByText(/work is on a new page/).count()) > 0;
  });
  await expect(teacher.getByText(/work is on a new page of the main board/)).toBeVisible();
  await teacher.getByRole("button", { name: "End groups" }).click();
  await expect(pad).toHaveCount(0, { timeout: 10_000 });
  await expect(learner.getByText(/Page 2\/2/).first()).toBeVisible({ timeout: 15_000 });
});

// A board with more than 20 pages (e.g. a long slide deck). Learners used to
// keep only 20, so their board never matched the teacher's: they asked for the
// whole board again and again, the class's live connection was flooded and
// writing stopped reaching anyone. The learner must keep seeing the writing,
// and the board must stay quiet once everyone is in step.
test("a board with more than 20 pages keeps working and doesn't flood the class", async ({ browser }) => {
  const { teacher, learner, hub } = await openClass(browser, "normal");
  const add = teacher.getByRole("button", { name: "Add a page" });
  for (let i = 0; i < 23; i++) await add.click();
  await expect(teacher.getByText(/Page 24\/24/)).toBeVisible();
  await expect(learner.getByText(/Page 24\/24/).first()).toBeVisible({ timeout: 20_000 });
  await teacher.waitForTimeout(4000); // let everyone settle
  const before = { req: hub.stats.events.get("board-sync-req") ?? 0, all: hub.stats.relayed };
  await teacher.waitForTimeout(12_000);
  const syncReqs = (hub.stats.events.get("board-sync-req") ?? 0) - before.req;
  const perSecond = (hub.stats.relayed - before.all) / 12;
  expect(syncReqs, "learner keeps asking for the whole board").toBeLessThanOrEqual(1);
  expect(perSecond, "live messages per second while idle").toBeLessThan(3);
  // Writing still reaches the learner.
  const learnerBefore = await ink(learner);
  await scribble(teacher, 2, 140);
  const seen = await within(15, async () => (await ink(learner)) - learnerBefore > 300);
  expect(seen).toBeGreaterThanOrEqual(0);
});

// A new page goes in after the page you're on, not at the very end — so adding
// one in the middle of an uploaded PDF keeps your place.
test("a new page is added after the current page, not at the end", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  const add = teacher.getByRole("button", { name: "Add a page" });
  await add.click(); await add.click();
  await expect(teacher.getByText(/Page 3\/3/)).toBeVisible();
  await teacher.getByRole("button", { name: "Previous page" }).click();
  await teacher.getByRole("button", { name: "Previous page" }).click();
  await expect(teacher.getByText(/Page 1\/3/)).toBeVisible();
  await add.click();
  await expect(teacher.getByText(/Page 2\/4/)).toBeVisible();
  await expect(learner.getByText(/Page 2\/4/).first()).toBeVisible({ timeout: 20_000 });
});

// Group tables: the teacher gives a table points; the learner sees the flash and the scoreboard.
test("group tables: the teacher awards points and the learner sees the table score", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  await teacher.getByRole("button", { name: "Group boards" }).click();
  await teacher.getByRole("button", { name: "Start groups" }).click();
  await expect(learner.getByRole("img", { name: /Your group's board/ })).toBeVisible({ timeout: 10_000 });
  for (const b of await teacher.getByRole("button", { name: /^Give 5 points to Group \d$/ }).all()) await b.click(); // whichever table the learner is at
  await expect(learner.getByText("+5 for your table!")).toBeVisible({ timeout: 15_000 });
  await expect(learner.getByRole("list", { name: "Table scores" }).getByRole("listitem").first()).toHaveAccessibleName(/1st, 5 points/);
  await learner.screenshot({ path: "test-results/tables-learner.png" });
  await teacher.screenshot({ path: "test-results/tables-teacher.png" });
});

// Quiz answers add points to the learner's table — once each, however many times it is announced.
test("group tables: right quiz answers earn the learner's table points, once", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  await teacher.getByRole("button", { name: "Group boards" }).click();
  await teacher.getByRole("button", { name: "Start groups" }).click();
  await expect(learner.getByRole("img", { name: /Your group's board/ })).toBeVisible({ timeout: 10_000 });
  const reveal = () => teacher.evaluate((id) => window.dispatchEvent(new CustomEvent("dm-quiz-revealed", { detail: { quizId: "q1", right: [{ id, idx: 0 }, { id, idx: 1 }] } })), GID);
  await reveal(); await reveal();
  await expect(learner.getByText("+2 for your table!")).toBeVisible({ timeout: 15_000 });
  await expect(learner.getByRole("list", { name: "Table scores" }).getByRole("listitem").first()).toHaveAccessibleName(/1st, 2 points/);
  await teacher.getByRole("checkbox", { name: /Games & quizzes earn points/ }).uncheck();
  await teacher.evaluate((id) => window.dispatchEvent(new CustomEvent("dm-quiz-revealed", { detail: { quizId: "q1", right: [{ id, idx: 2 }] } })), GID);
  await teacher.waitForTimeout(1500);
  await expect(learner.getByRole("list", { name: "Table scores" }).getByRole("listitem").first()).toHaveAccessibleName(/2 points/);
});

// A finished game round earns the learner's table points (1 per 3 right answers).
test("group tables: a finished game round earns the learner's table a point", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  await teacher.getByRole("button", { name: "Group boards" }).click();
  await teacher.getByRole("button", { name: "Start groups" }).click();
  await expect(learner.getByRole("img", { name: /Your group's board/ })).toBeVisible({ timeout: 10_000 });
  await teacher.getByRole("button", { name: "Hide — groups keep working" }).click();
  await teacher.getByRole("button", { name: "Games and quizzes" }).click();
  const panel = teacher.getByRole("dialog", { name: "Games and quizzes" });
  await panel.getByRole("button", { name: /Times Table Dragon/ }).click();
  await panel.getByLabel("Let learners play").check();
  const game = learner.getByRole("dialog", { name: "Game: Times Table Dragon" });
  await expect(game).toBeVisible({ timeout: 20_000 });
  await game.getByRole("button", { name: /Let.s play/ }).click();
  for (let i = 0; i < 3; i++) {
    const q = game.getByText(/\d+\s*×\s*\d+/).first();
    await expect(q).toBeVisible({ timeout: 15_000 });
    const m = (await q.textContent())!.match(/(\d+)\s*×\s*(\d+)/)!;
    await game.getByRole("button", { name: new RegExp(`^${Number(m[1]) * Number(m[2])}$`) }).first().click();
    await learner.waitForTimeout(900);
  }
  await learner.evaluate(() => { const real = Date.now; Date.now = () => real() + 200_000; }); // run the clock out
  await panel.getByRole("button", { name: "Hide games" }).click();
  await teacher.getByRole("button", { name: /^Groups \(/ }).click();
  await expect(teacher.getByRole("list", { name: "Table scores" }).getByRole("listitem").first()).toHaveAccessibleName(/1st, 1 points/, { timeout: 25_000 });
});

// Editing an item on the board: colour, turn, nudge, send to back; the learner sees it.
test("selected items can be recoloured, turned, nudged and sent to the back", async ({ browser }) => {
  const { teacher, learner, server } = await openClass(browser, "normal");
  const canvas = teacher.locator("canvas").first();
  await scribble(teacher, 1, 120);
  const bb = (await canvas.boundingBox())!;
  await teacher.getByRole("button", { name: /Select & move/ }).click();
  await teacher.mouse.click(bb.x + 100, bb.y + 120);
  const bar = teacher.getByRole("toolbar", { name: "Selected item" });
  await expect(bar).toBeVisible();
  await bar.getByRole("button", { name: "Edit item" }).click();
  const panel = teacher.getByRole("group", { name: "Edit item" });
  const first = () => server.saved()?.pages?.[0]?.[0] as { color?: string; pts: number[] } | undefined;
  await panel.getByRole("button", { name: "Colour #DC2626" }).click();
  await expect.poll(() => first()?.color, { timeout: 20_000 }).toBe("#DC2626");
  const before = first()!.pts.slice(0, 2);
  await panel.getByRole("button", { name: "Turn right" }).click();
  await expect.poll(() => first()?.pts.slice(0, 2).join(), { timeout: 20_000 }).not.toBe(before.join());
  const turned = first()!.pts[0];
  await panel.getByRole("button", { name: "Align left" }).click();
  await expect.poll(() => Math.min(...first()!.pts.filter((_, i) => i % 2 === 0)), { timeout: 20_000 }).toBeLessThan(0.01);
  await panel.getByRole("button", { name: "Send to back" }).click();
  await expect(teacher.getByText("Sent to the back")).toBeVisible();
  await teacher.keyboard.press("ArrowRight");
  await expect.poll(() => Math.min(...first()!.pts.filter((_, i) => i % 2 === 0)), { timeout: 20_000 }).toBeGreaterThan(0.003);
  expect(turned).not.toBeUndefined();
  await expect.poll(async () => ink(learner), { timeout: 20_000 }).toBeGreaterThan(0);
  await teacher.screenshot({ path: "test-results/edit-item.png" });
});

// The server stops answering mid-class (a database timeout): nobody is thrown
// out — both screens keep the class, say they're reconnecting, and carry on.
test("a server timeout mid-class doesn't throw anyone out", async ({ browser }) => {
  const { teacher, learner } = await openClass(browser, "normal");
  let down = true;
  for (const p of [teacher, learner]) {
    await p.context().route("**/api/live-sessions?id=**", (r) => (down ? r.fulfill({ status: 503, json: { error: "The server is busy — reconnecting…", busy: true } }) : r.fallback()));
  }
  await expect(teacher.getByText(/The server is slow right now — reconnecting/)).toBeVisible({ timeout: 20_000 });
  await expect(learner.getByText(/The server is slow right now — reconnecting/)).toBeVisible({ timeout: 25_000 });
  // The class is still on both screens: no "not in this class", no "Enter a PIN".
  await expect(teacher.locator("canvas").first()).toBeVisible();
  await expect(learner.locator("canvas").first()).toBeVisible();
  await expect(learner.getByRole("link", { name: "Enter a PIN" })).toHaveCount(0);
  // The server comes back: the banner goes by itself.
  down = false;
  await expect(teacher.getByText(/reconnecting/)).toHaveCount(0, { timeout: 20_000 });
  await expect(learner.getByText(/reconnecting/)).toHaveCount(0, { timeout: 25_000 });
});
