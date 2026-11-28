import { describe, expect, it } from "vitest";
import { addLateJoiners, awardTable, cleanPlan, makeGroups, moveMember, renameTable, tableRanking, tableScore, type GroupPlan } from "../../lib/groupBoards";

const plan = (): GroupPlan => ({ id: "p", task: "", open: true, names: {}, groups: makeGroups([{ id: "a", name: "A" }, { id: "b", name: "B" }, { id: "c", name: "C" }, { id: "d", name: "D" }], 2) });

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
