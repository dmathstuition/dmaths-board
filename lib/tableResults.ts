// Table scores kept with the class results (supabase/migration-table-scores.sql):
// cleaning what the teacher's screen sends, and putting saved rows back into
// "sets of tables" for the results page. Pure.
export type TableRow = { plan_id: string; group_id: string; name: string; emoji: string | null; score: number; parts: { t: number; g: number; q: number }; members: { id: string; name: string }[]; updated_at: string };
export type TableSet = { planId: string; updatedAt: string; tables: (TableRow & { place: number })[] };

const clip = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, n);
const pts = (v: unknown) => Math.max(0, Math.min(9999, Math.round(Number(v) || 0)));

export function cleanTables(v: unknown): Omit<TableRow, "plan_id" | "updated_at">[] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 8).filter((t: any) => t && typeof t.id === "string" && t.id).map((t: any) => ({
    group_id: clip(t.id, 20), name: clip(t.name, 30) || "Group", emoji: clip(t.emoji, 8) || null, score: pts(t.score),
    parts: { t: pts(t.parts?.t), g: pts(t.parts?.g), q: pts(t.parts?.q) },
    members: (Array.isArray(t.members) ? t.members : []).slice(0, 60).filter((m: any) => m && typeof m.id === "string")
      .map((m: any) => ({ id: clip(m.id, 60), name: clip(m.name, 60) || "Learner" })),
  }));
}

// Newest set of tables first; within a set, best table first (equal scores share a place).
export function tableSets(rows: TableRow[]): TableSet[] {
  const by = new Map<string, TableRow[]>();
  for (const r of rows) by.set(r.plan_id, [...(by.get(r.plan_id) ?? []), r]);
  return [...by.entries()].map(([planId, list]) => {
    const sorted = [...list].sort((a, b) => b.score - a.score || a.group_id.localeCompare(b.group_id, undefined, { numeric: true }));
    return { planId, updatedAt: sorted.reduce((m, r) => (r.updated_at > m ? r.updated_at : m), ""), tables: sorted.map((r, i) => ({ ...r, place: i > 0 && sorted[i - 1].score === r.score ? sorted.findIndex((x) => x.score === r.score) + 1 : i + 1 })) };
  }).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
}
