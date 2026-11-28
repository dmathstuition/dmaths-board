import { describe, expect, it } from "vitest";
import { addLateJoiners, awardTable, cleanPlan, makeGroups, moveMember, renameTable, tableRanking, tableScore, type GroupPlan } from "../../lib/groupBoards";

const plan = (): GroupPlan => ({ id: "p", task: "", open: true, names: {}, groups: makeGroups([{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }, { id: "d", name: "D" }], 2, () => 0) }); // fixed shuffle: a, c on one table; b, d on the other

describe("table scores", () => {
  it("gives every table a mascot and a zero score", () => {
    const p = plan();
    expect(p.groups.map((g) => g.emoji)).toEqual(["🦁", "🐯"]);
    expect(p.groups.every((g) => tableScore(g) === 0)).toBe(true);
  });
  it("awards and takes points, never below zero", () => {
    let p = awardTable(plan(), "g1", 5);
    p = awardTable(p, "g1", 1);
    expect(tableScore(p.groups[0])).toBe(6);
    expect(tableScore(awardTable(p, "g2", -3).groups[1])).toBe(0);
    expect(awardTable(p, "nope", 5)).toBe(p);
  });
  it("ranks tables, sharing a place on equal scores", () => {
    let p = awardTable(plan(), "g2", 5);
    expect(tableRanking(p).map((r) => [r.group.id, r.place])).toEqual([["g2", 1], ["g1", 2]]);
    p = awardTable(p, "g1", 5);
    expect(tableRanking(p).map((r) => r.place)).toEqual([1, 1]);
  });
  it("keeps scores when learners move or join late", () => {
    const p = awardTable(plan(), "g1", 4);
    expect(tableScore(moveMember(p, "b", "g2").groups[0])).toBe(4);
    expect(tableScore(addLateJoiners(p, [{ id: "z", name: "Z" }]).groups[0])).toBe(4);
  });
  it("renames a table, ignoring blanks", () => {
    expect(renameTable(plan(), "g1", "  The Lions ").groups[0].name).toBe("The Lions");
    expect(renameTable(plan(), "g1", "   ").groups[0].name).toBe("Group 1");
  });
  it("cleans scores from the network", () => {
    const c = cleanPlan({ id: "p", groups: [{ id: "g1", name: "T", members: [], score: 1e9, emoji: "🦁🦁🦁🦁🦁🦁🦁🦁🦁" }, { id: "g2", name: "U", members: [], score: "x" }] })!;
    expect(c.groups[0].score).toBe(9999); expect(c.groups[0].emoji!.length).toBeLessThanOrEqual(8); expect(c.groups[1].score).toBe(0);
  });
});

import { earnForLearner, gamePoints, tableScore as score } from "../../lib/groupBoards";
import { cleanTables, tableSets } from "../../lib/tableResults";

describe("games and quizzes feed the table", () => {
  it("values a game round at 1 point per 3 right answers, up to 10", () => {
    expect([0, 2, 3, 8, 9, 30, 300].map(gamePoints)).toEqual([0, 0, 1, 2, 3, 10, 10]);
  });
  it("adds a learner's points to their own table and records where they came from", () => {
    const p = plan();
    const withG = earnForLearner(p, "a", 3, "g")!, both = earnForLearner(withG, "c", 2, "q")!;
    const owner = (id: string) => p.groups.find((g) => g.members.includes(id))!.id;
    const g = (id: string) => both.groups.find((x) => x.id === owner(id))!;
    expect(score(g("a"))).toBe(5); expect(g("a").parts).toEqual({ t: 0, g: 3, q: 2 }); // a and c share a table
    expect(owner("a")).not.toBe(owner("d"));
    const other = earnForLearner(both, "d", 2, "q")!, od = other.groups.find((x) => x.id === owner("d"))!;
    expect(score(od)).toBe(2); expect(od.parts).toEqual({ t: 0, g: 0, q: 2 });
    expect(earnForLearner(p, "nobody", 5, "g")).toBe(p);
    expect(earnForLearner(null, "a", 5, "g")).toBeNull();
  });
});

describe("saving table scores", () => {
  it("cleans what the teacher's screen sends", () => {
    const t = cleanTables([{ id: "g1", name: "  Lions ", emoji: "🦁", score: 99999, parts: { t: 1, g: "x", q: 2 }, members: [{ id: "a", name: "Ada" }, { nope: 1 }] }, { name: "no id" }, null]);
    expect(t).toHaveLength(1);
    expect(t[0]).toMatchObject({ group_id: "g1", name: "Lions", score: 9999, parts: { t: 1, g: 0, q: 2 }, members: [{ id: "a", name: "Ada" }] });
    expect(cleanTables("x")).toEqual([]);
  });
  it("groups saved rows into sets of tables, newest first, ranked", () => {
    const row = (plan_id: string, group_id: string, score: number, at: string) => ({ plan_id, group_id, name: group_id, emoji: null, score, parts: { t: score, g: 0, q: 0 }, members: [], updated_at: at });
    const sets = tableSets([row("old", "g1", 3, "2026-01-01"), row("new", "g1", 5, "2026-01-02"), row("new", "g2", 5, "2026-01-02"), row("new", "g3", 1, "2026-01-02")]);
    expect(sets.map((s) => s.planId)).toEqual(["new", "old"]);
    expect(sets[0].tables.map((t) => t.place)).toEqual([1, 1, 3]);
  });
});
