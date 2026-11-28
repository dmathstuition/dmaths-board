import { describe, expect, it } from "vitest";
import { alignItem, canFill, canTurn, flipItem, recolour, sendToBack, setThickness, toggleFill, turnItem } from "../../lib/itemEdit";
import { itemBounds, type Stroke } from "../../lib/whiteboard";

const rect = (pts: number[], more: Partial<Stroke> = {}): Stroke => ({ id: "r", by: "t", color: "#0B1220", w: 4, kind: "rect", pts, ...more });

describe("editing an item on the board", () => {
  it("recolours and thickens only what makes sense", () => {
    expect(recolour(rect([0.1, 0.1, 0.3, 0.2]), "#DC2626")?.color).toBe("#DC2626");
    expect(recolour(rect([0.1, 0.1, 0.3, 0.2]), "#0B1220")).toBeNull();
    expect(recolour(rect([0.1, 0.1, 0.3, 0.2]), "red")).toBeNull();
    expect(recolour({ ...rect([0.5, 0.5]), kind: "image", text: "x" }, "#DC2626")).toBeNull();
    expect(setThickness(rect([0.1, 0.1, 0.3, 0.2]), 14)?.w).toBe(14);
    expect(setThickness({ ...rect([0.5, 0.5]), kind: "text", text: "hi" }, 14)).toBeNull();
  });
  it("toggles fill on shapes you can fill", () => {
    const on = toggleFill(rect([0.1, 0.1, 0.3, 0.2]))!;
    expect(on.fill).toBe(true); expect(toggleFill(on)!.fill).toBeUndefined();
    expect(canFill({ ...rect([0, 0, 1, 1]), kind: "line" })).toBe(false); expect(toggleFill({ ...rect([0, 0, 1, 1]), kind: "line" })).toBeNull();
  });
  it("turns a quarter turn about its centre, in real pixels", () => {
    // 320 × 100 px box → 100 × 320 px box, same centre
    const turned = turnItem(rect([0.4, 0.45, 0.6, 0.55]), 1)!;
    const b = itemBounds(turned);
    expect((b.x2 - b.x1) * 1600).toBeCloseTo(100, -1); expect((b.y2 - b.y1) * 1000).toBeCloseTo(320, -1);
    expect((b.x1 + b.x2) / 2).toBeCloseTo(0.5, 2); expect((b.y1 + b.y2) / 2).toBeCloseTo(0.5, 2);
    const back = itemBounds(turnItem(turned, -1)!);
    expect(back.x1).toBeCloseTo(0.4, 2); expect(back.y2).toBeCloseTo(0.55, 2);
    expect(turnItem({ ...rect([0.5, 0.5]), kind: "text", text: "hi" }, 1)).toBeNull(); expect(canTurn({ ...rect([0, 0]), kind: "note" })).toBe(false);
  });
  it("keeps a turned item on the page", () => {
    const b = itemBounds(turnItem(rect([0.0, 0.0, 0.5, 0.05]), 1)!);
    expect(b.x1).toBeGreaterThanOrEqual(0); expect(b.y1).toBeGreaterThanOrEqual(0);
  });
  it("flips a line across its box", () => {
    const line: Stroke = { id: "l", by: "t", color: "#0B1220", w: 4, kind: "line", pts: [0.2, 0.2, 0.4, 0.4] };
    expect(flipItem(line, "h")!.pts).toEqual([0.4, 0.2, 0.2, 0.4]);
    expect(flipItem(line, "v")!.pts).toEqual([0.2, 0.4, 0.4, 0.2]);
  });
  it("aligns to the page edges and centre", () => {
    const r = rect([0.2, 0.3, 0.4, 0.4]);
    expect(itemBounds(alignItem(r, "left")).x1).toBeCloseTo(0, 3);
    expect(itemBounds(alignItem(r, "right")).x2).toBeCloseTo(1, 3);
    const c = itemBounds(alignItem(r, "centre")); expect((c.x1 + c.x2) / 2).toBeCloseTo(0.5, 2);
    const m = itemBounds(alignItem(r, "middle")); expect((m.y1 + m.y2) / 2).toBeCloseTo(0.5, 2);
    expect(itemBounds(alignItem(r, "bottom")).y2).toBeCloseTo(1, 3);
  });
  it("sends an item to the back", () => {
    const a = { ...rect([0, 0, 0.1, 0.1]), id: "a" }, b = { ...rect([0, 0, 0.1, 0.1]), id: "b" }, c = { ...rect([0, 0, 0.1, 0.1]), id: "c" };
    expect(sendToBack([a, b, c], "c").map((x) => x.id)).toEqual(["c", "a", "b"]);
    expect(sendToBack([a, b, c], "a").map((x) => x.id)).toEqual(["a", "b", "c"]);
    expect(sendToBack([a, b, c], "zz")).toEqual([a, b, c]);
  });
});
