"use client";

import { useMemo, useState } from "react";
import { ChevronDown } from "lucide-react";
import type { Decision, Origin } from "@/lib/types";
import { cn } from "./ui";
import { ORIGIN, typeStyle } from "./flagship-style";

export function OriginBadges({ origins }: { origins: Origin[] }) {
  if (!origins.length) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {origins.length > 1 && <span className="font-mono text-[10px] tracking-[0.14em] text-ink-3" dir="ltr">MIXED</span>}
      {origins.map((o) => (
        <span key={o} className={cn("rounded-full border px-2 py-0.5 text-[11.5px] font-medium", ORIGIN[o].cls)}>
          {ORIGIN[o].label}
        </span>
      ))}
    </span>
  );
}

/** Long text: first lines shown, the rest behind "עוד". */
export function Expandable({ text, lines = 3, className }: { text: string; lines?: number; className?: string }) {
  const [open, setOpen] = useState(false);
  if (!text) return <p className={cn("text-ink-3", className)}>—</p>;
  const long = text.length > lines * 70;
  return (
    <div className={className}>
      <p
        className="whitespace-pre-line leading-relaxed"
        style={!open && long ? { display: "-webkit-box", WebkitLineClamp: lines, WebkitBoxOrient: "vertical", overflow: "hidden" } : undefined}
      >
        {text}
      </p>
      {long && (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-medium text-signal-2 hover:text-signal"
          aria-expanded={open}
        >
          {open ? "פחות" : "עוד"}
          <ChevronDown className={cn("size-3.5 transition", open && "rotate-180")} />
        </button>
      )}
    </div>
  );
}

export function DecisionLog({ decisions }: { decisions: Decision[] }) {
  const types = useMemo(() => {
    const seen = new Map<string, number>();
    decisions.forEach((d) => d.type && seen.set(d.type, (seen.get(d.type) ?? 0) + 1));
    return Array.from(seen.entries());
  }, [decisions]);
  const [filter, setFilter] = useState<string | null>(null);
  const [compact, setCompact] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const list = filter ? decisions.filter((d) => d.type === filter) : decisions;

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="סינון לפי סוג">
          <button
            type="button"
            onClick={() => setFilter(null)}
            className={cn(
              "rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 ring-inset transition",
              !filter ? "bg-signal text-white ring-signal" : "text-ink-2 ring-line hover:text-ink",
            )}
          >
            הכל <span className="num opacity-70">{decisions.length}</span>
          </button>
          {types.map(([t, n]) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(filter === t ? null : t)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium ring-1 ring-inset transition",
                filter === t ? typeStyle(t).chip : "text-ink-2 ring-line hover:text-ink",
              )}
              aria-pressed={filter === t}
            >
              <span className={cn("size-1.5 rounded-full", typeStyle(t).dot)} />
              <span dir="ltr">{t}</span>
              <span className="num opacity-70">{n}</span>
            </button>
          ))}
        </div>
        <div className="flex rounded-full border border-line p-0.5 text-[12.5px]" role="group" aria-label="תצוגה">
          {[
            { v: false, l: "מורחבת" },
            { v: true, l: "קומפקטית" },
          ].map((o) => (
            <button
              key={o.l}
              type="button"
              onClick={() => setCompact(o.v)}
              className={cn("rounded-full px-3 py-1 transition", compact === o.v ? "bg-white/10 text-ink" : "text-ink-3 hover:text-ink-2")}
              aria-pressed={compact === o.v}
            >
              {o.l}
            </button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <p className="panel px-5 py-8 text-center text-sm text-ink-2">אין רשומות מהסוג הזה.</p>
      ) : compact ? (
        <ul className="panel divide-y divide-line overflow-hidden">
          {list.map((d) => {
            const isOpen = open === d.id;
            return (
              <li key={d.id}>
                <button
                  type="button"
                  onClick={() => setOpen(isOpen ? null : d.id)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-start transition hover:bg-white/[.03]"
                  aria-expanded={isOpen}
                >
                  <span className="num w-9 shrink-0 font-mono text-[11px] text-ink-3" dir="ltr">{d.id}</span>
                  <span className={cn("size-2 shrink-0 rounded-full", typeStyle(d.type).dot)} title={d.type} />
                  <span className="min-w-0 flex-1 truncate font-medium">{d.title}</span>
                  <span className="hidden sm:block"><OriginBadges origins={d.origins} /></span>
                  <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition", isOpen && "rotate-180")} />
                </button>
                {isOpen && (
                  <div className="space-y-3 px-4 pb-4 ps-16 text-[14.5px] text-ink-2">
                    <p className="whitespace-pre-line leading-relaxed">{d.content || "—"}</p>
                    <SourceLine d={d} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((d) => (
            <article key={d.id} className="panel glow-border flex flex-col p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[12px] font-medium ring-1 ring-inset", typeStyle(d.type).chip)}>
                  <span className={cn("size-1.5 rounded-full", typeStyle(d.type).dot)} />
                  <span dir="ltr">{d.type || "—"}</span>
                </span>
                <span className="num font-mono text-[11px] text-ink-3" dir="ltr">
                  {d.id}
                  {d.date && ` · ${d.date}`}
                </span>
              </div>
              <h3 className="text-[17px] font-bold leading-snug">{d.title}</h3>
              <Expandable text={d.content} className="mt-2 text-[14.5px] text-ink-2" />
              <div className="mt-auto pt-4">
                <SourceLine d={d} />
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}

function SourceLine({ d }: { d: Decision }) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[12.5px]">
      <span className="label !text-[10px]" dir="ltr">SOURCE</span>
      <OriginBadges origins={d.origins} />
      {d.source && <span className="text-ink-3">{d.source}</span>}
    </div>
  );
}
