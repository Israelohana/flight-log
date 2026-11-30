import type { Origin } from "@/lib/types";

/** Colors per record type. New types in the sheet fall back to a neutral chip. */
export const TYPE_STYLE: Record<string, { chip: string; dot: string }> = {
  ideation: { chip: "bg-sky/10 text-sky ring-sky/25", dot: "bg-sky" },
  challenge: { chip: "bg-rose/10 text-rose ring-rose/25", dot: "bg-rose" },
  scamper: { chip: "bg-gold/10 text-gold ring-gold/25", dot: "bg-gold" },
  decision: { chip: "bg-signal/10 text-signal-2 ring-signal/30", dot: "bg-signal" },
  evolution: { chip: "bg-mint/10 text-mint ring-mint/25", dot: "bg-mint" },
  course: { chip: "bg-white/[.06] text-ink ring-white/15", dot: "bg-ink-2" },
};
const FALLBACK = { chip: "bg-white/5 text-ink-2 ring-white/10", dot: "bg-ink-3" };
export const typeStyle = (t: string) => TYPE_STYLE[t.trim().toLowerCase()] ?? FALLBACK;

export const ORIGIN: Record<Origin, { label: string; cls: string }> = {
  user: { label: "משתמש", cls: "border-signal/40 text-signal-2" },
  ai: { label: "AI", cls: "border-sky/40 text-sky" },
  course: { label: "מתודולוגיית הקורס", cls: "border-gold/40 text-gold" },
};

