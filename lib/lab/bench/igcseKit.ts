// Small helpers for the IGCSE practicals (igcsePhysics / igcseChemistry /
// igcseBiology): a number to read or work out, and a choice to make.
import { fix, near, num, type Field } from "@/lib/lab/bench/types";

// A number the learner reads or works out. `tol` is how far off is still right.
export const within = (abs: number, rel = 0) => (want: number) => Math.max(abs, Math.abs(want) * rel);
export function numField<S>(key: string, label: string, unit: string | undefined, want: (s: S, values: Record<string, string>) => number, tol: (want: number) => number, hint: string, dp = 2): Field {
  return {
    key, label, ...(unit ? { unit } : {}),
    check: (v, s, values) => { const w = want(s, values); return Number.isFinite(w) && near(v, w, tol(w)) ? true : hint; },
    answer: (s, values) => { const w = want(s, values); return fix(Number.isFinite(w) ? w : 0, dp); },
  };
}
// A choice. `right` can depend on the experiment (a random value from the set-up).
export function pickField<S>(key: string, label: string, options: string[], right: string | ((s: S, values: Record<string, string>) => string), hint: string): Field {
  const want = (s: S, values: Record<string, string>) => (typeof right === "function" ? right(s, values) : right);
  return { key, label, options, check: (v, s, values) => (v === want(s, values) ? true : hint), answer: (s, values) => want(s, values) };
}
// What was written in the notebook, as a number (or a fallback).
export const got = (values: Record<string, string>, key: string, fallback = NaN) => num(values[key] ?? "") ?? fallback;
