// Editing an item that's on the board: colour, line thickness, fill, rotate,
// flip, align to the page, and send to the back. Each returns a new item (or
// null when that edit means nothing for it). Pure.
import { BOARD_H, BOARD_W, FILLABLE, itemBounds, moveItem, roundPt, type ItemKind, type Stroke } from "@/lib/whiteboard";

const kindOf = (s: Stroke): ItemKind => s.kind ?? "pen";
// Drawn from points that can be turned and flipped.
const SHAPE_KINDS: ItemKind[] = ["pen", "hl", "line", "arrow", "rect", "ellipse", "tri", "dline", "darrow"];
const LINE_KINDS: ItemKind[] = SHAPE_KINDS;
const COLOURED: ItemKind[] = [...SHAPE_KINDS, "text", "note", "math", "zone", "cover"];

export const canRecolour = (s: Stroke) => COLOURED.includes(kindOf(s));
export const canThicken = (s: Stroke) => LINE_KINDS.includes(kindOf(s));
export const canFill = (s: Stroke) => FILLABLE.includes(kindOf(s));
export const canTurn = (s: Stroke) => SHAPE_KINDS.includes(kindOf(s));
export const canEditText = (s: Stroke) => ["text", "note", "math"].includes(kindOf(s));

export function recolour(s: Stroke, color: string): Stroke | null {
  return canRecolour(s) && /^#[0-9a-f]{6}$/i.test(color) && s.color !== color ? { ...s, color } : null;
}
export function setThickness(s: Stroke, w: number): Stroke | null {
  return canThicken(s) && w !== s.w ? { ...s, w: Math.max(1, Math.min(60, w)) } : null;
}
export function toggleFill(s: Stroke): Stroke | null {
  if (!canFill(s)) return null;
  const next = { ...s }; if (s.fill) delete next.fill; else next.fill = true;
  return next;
}

// Turn a quarter turn (clockwise for +1) about the item's centre. The board is
// wider than it is tall, so turn in real pixels, then put the item back inside the page.
export function turnItem(s: Stroke, quarters: 1 | -1): Stroke | null {
  if (!canTurn(s)) return null;
  const b = itemBounds(s), cx = ((b.x1 + b.x2) / 2) * BOARD_W, cy = ((b.y1 + b.y2) / 2) * BOARD_H;
  const pts = s.pts.map((v, i) => v); // copy
  for (let i = 0; i + 1 < pts.length; i += 2) {
    const dx = s.pts[i] * BOARD_W - cx, dy = s.pts[i + 1] * BOARD_H - cy;
    const [rx, ry] = quarters === 1 ? [-dy, dx] : [dy, -dx];
    pts[i] = roundPt((cx + rx) / BOARD_W); pts[i + 1] = roundPt((cy + ry) / BOARD_H);
  }
  return keepOnPage({ ...s, pts });
}
export function flipItem(s: Stroke, axis: "h" | "v"): Stroke | null {
  if (!canTurn(s)) return null;
  const b = itemBounds(s), mx = b.x1 + b.x2, my = b.y1 + b.y2;
  return { ...s, pts: s.pts.map((v, i) => roundPt(axis === "h" ? (i % 2 ? v : mx - v) : (i % 2 ? my - v : v))) };
}
// Nothing leaves the page.
function keepOnPage(s: Stroke): Stroke {
  const b = itemBounds(s);
  const dx = b.x1 < 0 ? -b.x1 : b.x2 > 1 ? 1 - b.x2 : 0, dy = b.y1 < 0 ? -b.y1 : b.y2 > 1 ? 1 - b.y2 : 0;
  return dx || dy ? { ...s, pts: s.pts.map((v, i) => roundPt(v + (i % 2 ? dy : dx))) } : s;
}

export type Align = "left" | "centre" | "right" | "top" | "middle" | "bottom";
export function alignItem(s: Stroke, how: Align): Stroke {
  const b = itemBounds(s), w = b.x2 - b.x1, h = b.y2 - b.y1;
  const x = how === "left" ? 0 : how === "right" ? 1 - w : how === "centre" ? (1 - w) / 2 : b.x1;
  const y = how === "top" ? 0 : how === "bottom" ? 1 - h : how === "middle" ? (1 - h) / 2 : b.y1;
  return moveItem(s, x - b.x1, y - b.y1);
}

// Move an item to the very back of a page's list (drawn first, so under everything else).
export function sendToBack(list: Stroke[], id: string): Stroke[] {
  const i = list.findIndex((x) => x.id === id);
  return i <= 0 ? list : [list[i], ...list.slice(0, i), ...list.slice(i + 1)];
}
