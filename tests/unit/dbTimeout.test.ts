import { afterEach, describe, expect, it, vi } from "vitest";
import { timedFetch } from "@/lib/supabase/admin";

describe("database calls can't hang a class", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("puts a time limit on database and auth calls, but not on uploads", async () => {
    const seen: (AbortSignal | undefined)[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_u: unknown, init?: RequestInit) => { seen.push(init?.signal ?? undefined); return new Response("{}"); }));
    await timedFetch("https://x.supabase.co/rest/v1/board_exams?select=*");
    await timedFetch("https://x.supabase.co/auth/v1/user");
    await timedFetch("https://x.supabase.co/storage/v1/object/materials/a.png", { method: "PUT" });
    expect(seen[0]).toBeInstanceOf(AbortSignal);
    expect(seen[1]).toBeInstanceOf(AbortSignal);
    expect(seen[2]).toBeUndefined();
  });
});
