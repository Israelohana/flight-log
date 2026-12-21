"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { ChevronDown, ChevronLeft, ChevronRight, Expand, X } from "lucide-react";
import type { Decision, Origin, RoadmapItem } from "@/lib/types";
import { StatusChip, TONE, cn } from "./ui";
import { ORIGIN, typeStyle } from "./flagship-style";
import { Phone } from "./phone";

/* ───────── small pieces ───────── */

export function OriginBadges({ origins }: { origins: Origin[] }) {
  if (!origins.length) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      {origins.map((o) => (
        <span key={o} className={cn("whitespace-nowrap rounded-full border px-2 py-0.5 text-[12px] font-medium", ORIGIN[o].cls)}>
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
          className="mt-1 inline-flex items-center gap-1 text-[13.5px] font-medium text-signal-2 hover:text-signal"
          aria-expanded={open}
        >
          {open ? "פחות" : "עוד"}
          <ChevronDown className={cn("size-3.5 transition", open && "rotate-180")} />
        </button>
      )}
    </div>
  );
}

/* ───────── product gallery + full-size viewer ───────── */

export type GalleryScreen = { src: string; title: string };

export function ProductGallery({ screens }: { screens: GalleryScreen[] }) {
  const [index, setIndex] = useState<number | null>(null);
  const open = index !== null;
  const go = useCallback((d: number) => setIndex((i) => (i === null ? i : (i + d + screens.length) % screens.length)), [screens.length]);

  useEffect(() => {
    if (!open) return;
    // RTL: the left arrow moves forward
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") go(1);
      if (e.key === "ArrowRight") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, go]);

  const cur = index !== null ? screens[index] : null;

  return (
    <>
      <ul className={cn("-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6 lg:mx-0 lg:grid lg:gap-5 lg:overflow-visible lg:px-0", screens.length <= 4 ? "lg:grid-cols-4 lg:gap-10 lg:px-16" : "lg:grid-cols-6")}>
        {screens.map((s, i) => (
          <li key={s.src} className="w-[38%] shrink-0 snap-start sm:w-[24%] lg:w-auto">
            <button type="button" onClick={() => setIndex(i)} className="group block w-full text-start" aria-label={`הגדלת המסך: ${s.title}`}>
              <Phone src={s.src} alt={`RIDY — ${s.title}`} className="transition duration-300 group-hover:-translate-y-1" />
              <span className="mt-3 flex items-center justify-center gap-1.5 text-[13.5px] text-ink-2 group-hover:text-ink">
                {s.title}
                <Expand className="size-3 opacity-0 transition group-hover:opacity-70" />
              </span>
            </button>
          </li>
        ))}
      </ul>

      <Dialog.Root open={open} onOpenChange={(v) => !v && setIndex(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm" />
          <Dialog.Content className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 p-4 focus:outline-none" dir="rtl">
            <Dialog.Title className="sr-only">{cur?.title ?? "מסך"}</Dialog.Title>
            <Dialog.Description className="sr-only">צילום מסך מתוך אפליקציית RIDY בפיתוח</Dialog.Description>
            {cur && (
              <>
                <div className="h-[min(80dvh,880px)]">
                  <Phone src={cur.src} alt={`RIDY — ${cur.title}`} eager className="h-full w-auto" />
                </div>
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => go(-1)} className="grid size-10 place-items-center rounded-full bg-white/10 text-ink hover:bg-white/15" aria-label="המסך הקודם">
                    <ChevronRight className="size-5" />
                  </button>
                  <p className="min-w-32 text-center text-[15px]">
                    {cur.title}{" "}
                    <span className="num text-ink-3">
                      · {index! + 1}/{screens.length}
                    </span>
                  </p>
                  <button type="button" onClick={() => go(1)} className="grid size-10 place-items-center rounded-full bg-white/10 text-ink hover:bg-white/15" aria-label="המסך הבא">
                    <ChevronLeft className="size-5" />
                  </button>
                </div>
                <Dialog.Close className="absolute end-4 top-4 grid size-10 place-items-center rounded-full bg-white/10 text-ink hover:bg-white/15" aria-label="סגירה">
                  <X className="size-5" />
                </Dialog.Close>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/* ───────── roadmap ───────── */

function Priority({ item }: { item: RoadmapItem }) {
  if (!item.priority) return null;
  return (
    <span className={cn("whitespace-nowrap rounded-md px-1.5 py-0.5 text-[12.5px] font-medium", item.priorityLevel === "high" ? "bg-signal/15 text-signal-2" : "bg-white/5 text-ink-2")}>
      עדיפות {item.priority}
    </span>
  );
}

function StageDetail({ r }: { r: RoadmapItem }) {
  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusChip tone={r.tone} label={r.status} className="whitespace-nowrap" />
        <Priority item={r} />
      </div>
      {r.note && <p className="text-[15px] leading-relaxed text-ink">{r.note}</p>}
      {r.course && (
        <p className="text-[14px] text-ink-2">
          קשר לקורס: <span className="text-ink">{r.course}</span>
        </p>
      )}
    </div>
  );
}

const dotCls = (r: RoadmapItem, on = false) =>
  cn(
    "grid place-items-center rounded-full transition",
    r.tone === "landed" && "bg-mint",
    r.tone === "inflight" && "bg-signal",
    r.tone === "delayed" && "bg-rose",
    (r.tone === "boarding" || r.tone === "unknown") && "border-2 border-dashed border-ink-3 bg-night",
    on && "ring-4 ring-white/20",
  );

export function RoadmapExplorer({ items }: { items: RoadmapItem[] }) {
  const firstActive = items.find((r) => r.tone === "inflight" || r.tone === "delayed") ?? items[0];
  const [sel, setSel] = useState<string | undefined>(firstActive?.id);
  const [showAll, setShowAll] = useState(false);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const selected = items.find((r) => r.id === sel);
  const doneCount = items.filter((r) => r.tone === "landed").length;
  const mobileList = showAll ? items : items.filter((r) => r.tone !== "landed");

  return (
    <div>
      {/* desktop: clickable flight path + detail */}
      <div className="hidden lg:block">
        <ol className="relative flex justify-between" aria-label="שלבי מפת הדרכים">
          <span className="absolute inset-x-6 top-[14px] h-px bg-white/10" aria-hidden />
          {items.map((r) => {
            const on = r.id === sel;
            return (
              <li key={r.id} className="relative flex w-0 flex-1 justify-center">
                <button
                  type="button"
                  onClick={() => setSel(r.id)}
                  aria-pressed={on}
                  className={cn("flex w-full flex-col items-center gap-2 rounded-xl px-1 pb-2 pt-1 text-center transition", on ? "bg-white/[.05]" : "hover:bg-white/[.03]")}
                >
                  <span className={cn(dotCls(r, on), "mt-0.5 size-[18px]")}>{r.tone === "inflight" && <span className="size-1.5 animate-blink rounded-full bg-white" />}</span>
                  <span className={cn("text-[12.5px] leading-tight", on ? "font-semibold text-ink" : "text-ink-2")} dir="ltr">
                    {r.stage}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        {selected && (
          <div className="mt-5 grid grid-cols-[240px_1fr] gap-8 border-t border-white/[.06] pt-6">
            <div>
              <p className="num font-mono text-[13px] text-ink-3" dir="ltr" style={{ textAlign: "right" }}>
                {selected.id}
              </p>
              <h3 className="mt-1 text-[22px] font-bold leading-tight" dir="ltr" style={{ textAlign: "right" }}>
                {selected.stage}
              </h3>
            </div>
            <StageDetail r={selected} />
          </div>
        )}
      </div>

      {/* mobile: vertical list, completed stages folded */}
      <div className="lg:hidden">
        <ol className="relative">
          <span className="absolute inset-y-3 start-[8px] w-px bg-white/10" aria-hidden />
          {mobileList.map((r) => {
            const isOpen = openRow === r.id;
            return (
              <li key={r.id} className="relative">
                <button type="button" onClick={() => setOpenRow(isOpen ? null : r.id)} aria-expanded={isOpen} className="flex w-full items-center gap-3 py-3 text-start">
                  <span className={cn(dotCls(r), "relative size-[17px] shrink-0")} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium" dir="ltr" style={{ textAlign: "right" }}>
                    {r.stage}
                  </span>
                  <span className={cn("whitespace-nowrap text-[13.5px]", TONE[r.tone].text)}>{r.status}</span>
                  <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition", isOpen && "rotate-180")} />
                </button>
                {isOpen && (
                  <div className="pb-4 ps-8">
                    <StageDetail r={r} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
        {doneCount > 0 && (
          <button type="button" onClick={() => setShowAll((v) => !v)} className="mt-2 text-[14px] font-medium text-signal-2">
            {showAll ? "הסתרת השלבים שהושלמו" : `הצגת ${doneCount} השלבים שהושלמו`}
          </button>
        )}
      </div>

      {/* desktop: the full list on demand */}
      <div className="mt-6 hidden lg:block">
        <button type="button" onClick={() => setShowAll((v) => !v)} className="inline-flex items-center gap-1 text-[14px] font-medium text-signal-2 hover:text-signal" aria-expanded={showAll}>
          {showAll ? "הסתרת הרשימה המלאה" : `כל ${items.length} השלבים ברשימה`}
          <ChevronDown className={cn("size-4 transition", showAll && "rotate-180")} />
        </button>
        {showAll && (
          <table className="mt-3 w-full text-[14px]">
            <thead>
              <tr className="text-[13px] text-ink-3">
                <th className="py-2 text-start font-normal">שלב</th>
                <th className="py-2 text-start font-normal">סטטוס</th>
                <th className="py-2 text-start font-normal">קשר לקורס</th>
                <th className="py-2 text-start font-normal">תוצר / הערה</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[.06]">
              {items.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="whitespace-nowrap py-3 pe-4">
                    <span className="num me-2 font-mono text-[12.5px] text-ink-3" dir="ltr">
                      {r.id}
                    </span>
                    <span dir="ltr">{r.stage}</span>
                  </td>
                  <td className={cn("whitespace-nowrap py-3 pe-4", TONE[r.tone].text)}>{r.status}</td>
                  <td className="py-3 pe-4 text-ink-2">{r.course}</td>
                  <td className="py-3 text-ink-2">{r.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/* ───────── what's next ───────── */

export function NextList({ items, visible = 3 }: { items: RoadmapItem[]; visible?: number }) {
  const [all, setAll] = useState(false);
  const list = all ? items : items.slice(0, visible);
  return (
    <div>
      <ol className="divide-y divide-white/[.06]">
        {list.map((r, i) => (
          <li key={r.id} className="flex gap-4 py-4 first:pt-0">
            <span className={cn("num w-6 shrink-0 font-mono text-[20px] font-bold leading-7", i === 0 ? "text-signal" : "text-ink-3")}>{i + 1}</span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h3 className="text-[16px] font-semibold" dir="ltr">
                  {r.stage}
                </h3>
                <span className={cn("whitespace-nowrap text-[13.5px]", TONE[r.tone].text)}>{r.status}</span>
                <Priority item={r} />
              </div>
              {r.note && <p className="mt-1 text-[14.5px] leading-relaxed text-ink-2">{r.note}</p>}
            </div>
          </li>
        ))}
      </ol>
      {items.length > visible && (
        <button type="button" onClick={() => setAll((v) => !v)} className="mt-1 text-[14px] font-medium text-signal-2 hover:text-signal">
          {all ? "פחות" : `עוד ${items.length - visible} שלבים פתוחים`}
        </button>
      )}
    </div>
  );
}

/* ───────── decision log ───────── */

export function DecisionLog({ decisions }: { decisions: Decision[] }) {
  const types = useMemo(() => {
    const seen = new Map<string, number>();
    decisions.forEach((d) => d.type && seen.set(d.type, (seen.get(d.type) ?? 0) + 1));
    return Array.from(seen.entries());
  }, [decisions]);
  const [filter, setFilter] = useState<string | null>(null);
  const [openIds, setOpenIds] = useState<Set<string>>(new Set());
  const list = filter ? decisions.filter((d) => d.type === filter) : decisions;
  const allOpen = list.length > 0 && list.every((d) => openIds.has(d.id));
  const toggle = (id: string) =>
    setOpenIds((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1" role="group" aria-label="סינון לפי סוג">
          <button
            type="button"
            onClick={() => setFilter(null)}
            aria-pressed={!filter}
            className={cn("rounded-full px-3 py-1.5 text-[13.5px] transition", !filter ? "bg-white/10 text-ink" : "text-ink-2 hover:text-ink")}
          >
            הכל <span className="num text-ink-3">{decisions.length}</span>
          </button>
          {types.map(([t, n]) => (
            <button
              key={t}
              type="button"
              onClick={() => setFilter(filter === t ? null : t)}
              aria-pressed={filter === t}
              className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13.5px] transition", filter === t ? "bg-white/10 text-ink" : "text-ink-2 hover:text-ink")}
            >
              <span className={cn("size-1.5 rounded-full", typeStyle(t).dot)} />
              <span dir="ltr">{t}</span>
              <span className="num text-ink-3">{n}</span>
            </button>
          ))}
        </div>
        <button type="button" onClick={() => setOpenIds(allOpen ? new Set() : new Set(list.map((d) => d.id)))} className="text-[13.5px] font-medium text-signal-2 hover:text-signal">
          {allOpen ? "כיווץ הכל" : "פתיחת הכל"}
        </button>
      </div>

      {list.length === 0 ? (
        <p className="py-6 text-center text-[14px] text-ink-2">אין רשומות מהסוג הזה.</p>
      ) : (
        <ul className="divide-y divide-white/[.06] border-y border-white/[.06]">
          {list.map((d) => {
            const isOpen = openIds.has(d.id);
            return (
              <li key={d.id}>
                <button type="button" onClick={() => toggle(d.id)} className="flex w-full items-center gap-3 py-3.5 text-start" aria-expanded={isOpen}>
                  <span className={cn("size-2 shrink-0 rounded-full", typeStyle(d.type).dot)} title={d.type} />
                  <span className="min-w-0 flex-1 truncate text-[15px] font-medium">{d.title}</span>
                  <span className="hidden whitespace-nowrap text-[13px] text-ink-3 sm:inline" dir="ltr">
                    {d.type}
                  </span>
                  <span className="hidden sm:block">
                    <OriginBadges origins={d.origins} />
                  </span>
                  <ChevronDown className={cn("size-4 shrink-0 text-ink-3 transition", isOpen && "rotate-180")} />
                </button>
                {isOpen && (
                  <div className="space-y-3 pb-5 ps-5 text-[14.5px]">
                    <p className="whitespace-pre-line leading-relaxed text-ink">{d.content || "—"}</p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[13px] text-ink-2">
                      <OriginBadges origins={d.origins} />
                      {d.source && <span>מקור: {d.source}</span>}
                      {d.date && (
                        <span className="num" dir="ltr">
                          {d.date}
                        </span>
                      )}
                      <span className="num font-mono text-ink-3" dir="ltr">
                        {d.id}
                      </span>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
