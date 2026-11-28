"use client";
import { COLORS, NOTE_COLORS, SIZES, type Stroke } from "@/lib/whiteboard";
import { canEditText, canFill, canRecolour, canThicken, canTurn, type Align } from "@/lib/itemEdit";

// The panel for editing the selected item on the board (lib/itemEdit.ts).
// Only what applies to that item is shown.
export type EditAction =
  | { do: "colour"; color: string } | { do: "thickness"; w: number } | { do: "fill" }
  | { do: "turn"; by: 1 | -1 } | { do: "flip"; axis: "h" | "v" } | { do: "align"; how: Align }
  | { do: "back" } | { do: "front" } | { do: "text" } | { do: "nextPage" };

const ALIGNS: [Align, string, string][] = [["left", "⇤", "Align left"], ["centre", "↔", "Centre across the page"], ["right", "⇥", "Align right"], ["top", "⤒", "Align to top"], ["middle", "↕", "Centre down the page"], ["bottom", "⤓", "Align to bottom"]];

export default function ItemEdit({ item, onEdit, onClose, canNextPage }: { item: Stroke; onEdit: (a: EditAction) => void; onClose: () => void; canNextPage: boolean }) {
  const btn = "flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-white/10 px-2 text-xs font-black hover:bg-white/20";
  const palette = item.kind === "note" ? NOTE_COLORS : COLORS;
  const row = "flex flex-wrap items-center gap-1";
  const label = "w-14 shrink-0 text-[10px] font-black uppercase tracking-wider text-white/55";
  return (
    <div role="group" aria-label="Edit item" className="absolute bottom-16 left-1/2 z-30 grid max-w-[96%] -translate-x-1/2 gap-2 rounded-2xl bg-[#0B1220] p-2.5 text-white shadow-2xl ring-1 ring-white/15">
      <div className="flex items-center justify-between">
        <p className="text-xs font-black">Edit item</p>
        <button type="button" onClick={onClose} aria-label="Close edit panel" className="h-7 w-7 rounded-md text-white/60 hover:bg-white/10">✕</button>
      </div>
      {canRecolour(item) && (
        <div className={row}><span className={label}>Colour</span>
          {palette.map((c) => (
            <button key={c} type="button" onClick={() => onEdit({ do: "colour", color: c })} aria-label={`Colour ${c}`} aria-pressed={item.color.toLowerCase() === c.toLowerCase()}
              className={`h-8 w-8 rounded-full ring-2 ring-offset-2 ring-offset-[#0B1220] ${item.color.toLowerCase() === c.toLowerCase() ? "ring-amber-400" : "ring-white/20"}`} style={{ background: c }} />
          ))}
        </div>
      )}
      {(canThicken(item) || canFill(item)) && (
        <div className={row}><span className={label}>Line</span>
          {canThicken(item) && SIZES.map((w) => (
            <button key={w} type="button" onClick={() => onEdit({ do: "thickness", w })} aria-label={`Line thickness ${w}`} aria-pressed={item.w === w} className={`${btn} ${item.w === w ? "!bg-amber-400 text-[#0B1220]" : ""}`}>
              <span className="block rounded-full bg-current" style={{ width: 18, height: Math.min(10, Math.max(2, w / 2)) }} />
            </button>
          ))}
          {canFill(item) && <button type="button" onClick={() => onEdit({ do: "fill" })} aria-pressed={!!item.fill} className={`${btn} ${item.fill ? "!bg-amber-400 text-[#0B1220]" : ""}`}>Fill</button>}
        </div>
      )}
      {canTurn(item) && (
        <div className={row}><span className={label}>Turn</span>
          <button type="button" onClick={() => onEdit({ do: "turn", by: -1 })} aria-label="Turn left" className={btn}>⟲ 90°</button>
          <button type="button" onClick={() => onEdit({ do: "turn", by: 1 })} aria-label="Turn right" className={btn}>⟳ 90°</button>
          <button type="button" onClick={() => onEdit({ do: "flip", axis: "h" })} aria-label="Flip left to right" className={btn}>⇋ Flip</button>
          <button type="button" onClick={() => onEdit({ do: "flip", axis: "v" })} aria-label="Flip upside down" className={btn}>⇅ Flip</button>
        </div>
      )}
      <div className={row}><span className={label}>Align</span>
        {ALIGNS.map(([how, glyph, name]) => <button key={how} type="button" onClick={() => onEdit({ do: "align", how })} aria-label={name} title={name} className={btn}>{glyph}</button>)}
      </div>
      <div className={row}><span className={label}>Order</span>
        <button type="button" onClick={() => onEdit({ do: "front" })} aria-label="Bring to front" className={btn}>To front</button>
        <button type="button" onClick={() => onEdit({ do: "back" })} aria-label="Send to back" className={btn}>To back</button>
        {canEditText(item) && <button type="button" onClick={() => onEdit({ do: "text" })} aria-label="Edit the text" className={btn}>✎ Edit text</button>}
        <button type="button" onClick={() => onEdit({ do: "nextPage" })} disabled={!canNextPage} aria-label="Copy to the next page" className={`${btn} disabled:opacity-35`}>Copy to next page</button>
      </div>
      <p className="text-[10px] font-semibold text-white/45">Keys: arrows nudge · Ctrl+D copies · [ sends back · ] brings forward</p>
    </div>
  );
}
