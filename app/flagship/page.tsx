import type { Metadata } from "next";
import { ArrowLeft, Compass, Rocket, Target } from "lucide-react";
import { getFlightData } from "@/lib/data";
import type { Decision, Priority, RoadmapItem, StatusTone } from "@/lib/types";
import { EmptyState, StatusChip, TONE, cn } from "@/components/ui";
import { DecisionLog, Expandable, OriginBadges } from "@/components/flagship-client";
import { typeStyle } from "@/components/flagship-style";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "פרויקט הדגל" };

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 };
const TONE_RANK: Record<StatusTone, number> = { delayed: 0, inflight: 1, boarding: 2, unknown: 3, landed: 4 };
const PRIORITY_LABEL: Record<Priority, string> = { high: "HIGH", medium: "MED", low: "LOW", none: "" };

function fetchedTime(iso: string) {
  return new Intl.DateTimeFormat("he-IL", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function SectionHead({ n, code, title, note }: { n: string; code: string; title: string; note?: string }) {
  return (
    <header className="mb-5 flex flex-col gap-1.5 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <p className="mb-2 flex items-center gap-2 font-mono text-[11px] tracking-[0.22em] text-signal" dir="ltr">
          <span className="text-ink-3">{n}</span>
          <span className="h-px w-5 bg-signal" />
          {code}
        </p>
        <h2 className="text-[24px] font-bold tracking-tight sm:text-[28px]">{title}</h2>
      </div>
      {note && <p className="max-w-md text-[13px] leading-relaxed text-ink-3">{note}</p>}
    </header>
  );
}

function PriorityTag({ level, raw }: { level: Priority; raw: string }) {
  if (level === "none" && !raw) return null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11.5px] font-medium",
        level === "high" ? "bg-signal/15 text-signal-2" : "bg-white/5 text-ink-2",
      )}
    >
      {raw || PRIORITY_LABEL[level]}
      {PRIORITY_LABEL[level] && (
        <span className="font-mono text-[9.5px] tracking-wider opacity-70" dir="ltr">
          {PRIORITY_LABEL[level]}
        </span>
      )}
    </span>
  );
}

function Instrument({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl border border-white/[.07] bg-white/[.03] p-4", className)}>
      <p className="label mb-2 !text-[10.5px]" dir="ltr">
        {label}
      </p>
      <div className="text-[15px] leading-relaxed text-ink">{children}</div>
    </div>
  );
}

/** "מפגש 1: עבודה עם AI; מפגש 2: …" → [{label, text}] */
function splitCourse(content: string) {
  return content
    .split(/;|\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf(":");
      return i > 0 ? { label: s.slice(0, i).trim(), text: s.slice(i + 1).trim() } : { label: "", text: s };
    });
}

export default async function FlagshipPage() {
  const { flagship, source } = await getFlightData();
  const { project, roadmap, decisions, found } = flagship;

  if (source.kind !== "live") {
    return (
      <div className="pt-6">
        <EmptyState
          icon={<Rocket className="size-6" />}
          title="פרויקט הדגל מוצג רק מתוך הגיליון"
          body={
            source.kind === "demo"
              ? "העמוד הזה לא מציג נתוני דוגמה. כשהחיבור ל-Google Sheets מוגדר, יופיעו כאן הלשוניות Flagship Project, Product Roadmap ו-Product Decisions."
              : "אין כרגע קשר עם הגיליון, ולכן לא מוצג תוכן. נסו לרענן בעוד רגע."
          }
        />
      </div>
    );
  }

  if (!found.flagship && !found.roadmap && !found.decisions) {
    return (
      <div className="pt-6">
        <EmptyState
          icon={<Rocket className="size-6" />}
          title="לא נמצאו לשוניות פרויקט הדגל"
          body="העמוד מחפש בגיליון לשוניות בשם Flagship Project, Product Roadmap ו-Product Decisions."
        />
      </div>
    );
  }

  /* ───── derived from the sheet ───── */
  const total = roadmap.length;
  const count = (t: StatusTone) => roadmap.filter((r) => r.tone === t).length;
  const done = count("landed");
  const inflight = count("inflight");
  const planned = count("boarding");
  const stuck = count("delayed");
  const pct = total ? Math.round((done / total) * 100) : 0;

  const next = roadmap
    .filter((r) => r.tone !== "landed")
    .sort((a, b) => PRIORITY_RANK[a.priorityLevel] - PRIORITY_RANK[b.priorityLevel] || TONE_RANK[a.tone] - TONE_RANK[b.tone] || a.row - b.row);
  const active = roadmap.filter((r) => r.tone === "inflight" || r.tone === "delayed");

  const byType = (t: string) => decisions.filter((d) => d.type.trim().toLowerCase() === t);
  const courseRecords = byType("course");
  const ideation = byType("ideation");
  const evolution = decisions.filter((d) => ["evolution", "decision"].includes(d.type.trim().toLowerCase()));

  const courseGroups: { link: string; items: RoadmapItem[] }[] = [];
  roadmap.forEach((r) => {
    const link = r.course || "ללא קשר מוגדר";
    const g = courseGroups.find((x) => x.link === link);
    if (g) g.items.push(r);
    else courseGroups.push({ link, items: [r] });
  });

  const metricsStage = roadmap.find((r) => /metric|מדידה|מדד/i.test(`${r.stage} ${r.course}`));
  const fetched = source.fetchedAt;

  return (
    <div className="space-y-14 pb-6">
      {/* ───────── 01 · HERO ───────── */}
      <section className="relative overflow-hidden rounded-[32px] border border-line bg-gradient-to-b from-night-2 via-night to-[#050A15]">
        <div className="hud-grid pointer-events-none absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent_75%)]" />
        <div className="pointer-events-none absolute -top-40 start-0 h-80 w-[55%] rounded-full bg-signal/20 blur-[110px]" />
        <svg className="pointer-events-none absolute inset-x-0 top-10 h-40 w-full opacity-60" viewBox="0 0 1000 160" preserveAspectRatio="none" aria-hidden>
          <path d="M0 140 C 180 120, 260 40, 420 60 S 700 130, 1000 20" fill="none" stroke="#FF6B2C" strokeOpacity=".35" strokeWidth="1.5" strokeDasharray="3 7" />
        </svg>

        <div className="relative p-5 sm:p-10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-2 font-mono text-[11px] tracking-[0.22em] text-signal" dir="ltr">
              <span className="size-1.5 animate-blink rounded-full bg-signal shadow-[0_0_8px_#FF6B2C]" />
              FLAGSHIP PROJECT · MISSION CONTROL
            </p>
            <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-ink-3">
              {project?.updatedAt && (
                <span>
                  עודכן בגיליון: <span className="num text-ink-2">{project.updatedAt}</span>
                </span>
              )}
              <span className="hidden sm:inline">·</span>
              <span>
                נמשך <span className="num text-ink-2">{fetchedTime(fetched)}</span>
              </span>
            </div>
          </div>

          {project ? (
            <>
              <div className="mt-8 grid gap-8 lg:grid-cols-[1.25fr_1fr] lg:items-end">
                <div>
                  <h1 className="text-[64px] font-black leading-[.9] tracking-[-0.02em] sm:text-[104px]" dir="ltr" style={{ textAlign: "right" }}>
                    {project.name || "—"}
                  </h1>
                  {project.tagline && (
                    <p className="mt-3 text-[24px] font-semibold text-signal-2 sm:text-[30px]" dir="ltr" style={{ textAlign: "right" }}>
                      {project.tagline}
                    </p>
                  )}
                  {project.vision && <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-2 sm:text-[19px]">{project.vision}</p>}
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Instrument label="STATUS">
                    <StatusChip tone={project.tone} label={project.status} />
                  </Instrument>
                  <Instrument label="AUDIENCE">{project.audience || "—"}</Instrument>
                  <Instrument label="BUILD STACK" className="col-span-2">
                    {project.stack || "—"}
                  </Instrument>
                  <Instrument label="COURSE-END TARGET" className="col-span-2">
                    {project.goal || "—"}
                  </Instrument>
                </div>
              </div>

              <div className="mt-8 grid gap-3 lg:grid-cols-[1.25fr_1fr]">
                <div className="rounded-2xl border border-signal/25 bg-signal/[.06] p-5">
                  <p className="mb-2 font-mono text-[11px] tracking-[0.2em] text-signal" dir="ltr">
                    HOW MIGHT WE
                  </p>
                  <p className="text-[18px] font-medium leading-relaxed sm:text-[20px]">{project.hmw || "—"}</p>
                </div>
                <div className="grid gap-3">
                  {project.problem && (
                    <div className="rounded-2xl border border-white/[.07] bg-white/[.03] p-4">
                      <p className="label mb-1.5 !text-[10.5px]" dir="ltr">
                        PROBLEM
                      </p>
                      <p className="text-[14.5px] leading-relaxed text-ink-2">{project.problem}</p>
                    </div>
                  )}
                  <div className="rounded-2xl border border-gold/30 bg-gold/[.07] p-4">
                    <p className="mb-1.5 font-mono text-[10.5px] tracking-[0.16em] text-gold" dir="ltr">
                      VALIDATION
                    </p>
                    <p className="text-[14.5px] leading-relaxed text-ink">{project.validation || "לא צוין סטטוס אימות"}</p>
                  </div>
                </div>
              </div>

              {project.extras.length > 0 && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {project.extras.map((x) => (
                    <Instrument key={x.label} label={x.label}>
                      {x.value}
                    </Instrument>
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="mt-8 text-ink-2">לשונית Flagship Project {found.flagship ? "ריקה" : "לא נמצאה בגיליון"}.</p>
          )}
        </div>
      </section>

      {/* ───────── 02 · PROGRESS ───────── */}
      <section>
        <SectionHead
          n="02"
          code="MISSION PROGRESS"
          title="התקדמות לפי אבני דרך"
          note="המדד סופר אבני דרך שהושלמו מתוך כלל אבני הדרך בגיליון. הוא לא מודד השלמת קוד או מוכנות להשקה."
        />
        {total === 0 ? (
          <EmptyState title="אין עדיין אבני דרך" body="הוסיפו שורות ללשונית Product Roadmap." />
        ) : (
          <div className="panel p-5 sm:p-7">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                { code: "LANDED", label: "הושלמו", v: done, tone: "landed" as StatusTone },
                { code: "IN FLIGHT", label: "בתהליך", v: inflight, tone: "inflight" as StatusTone },
                { code: "BOARDING", label: "מתוכננים", v: planned, tone: "boarding" as StatusTone },
                { code: "DELAYED", label: "תקועים", v: stuck, tone: "delayed" as StatusTone },
              ].map((x) => (
                <div key={x.code} className="rounded-xl border border-white/[.06] bg-white/[.02] p-4">
                  <p className={cn("font-mono text-[10.5px] tracking-[0.18em]", TONE[x.tone].text)} dir="ltr">
                    {x.code}
                  </p>
                  <p className="num mt-1 text-[40px] font-bold leading-none">{x.v}</p>
                  <p className="mt-1.5 text-[13px] text-ink-2">{x.label}</p>
                </div>
              ))}
            </div>

            <div className="mt-6">
              <div className="mb-2 flex items-baseline justify-between gap-3 text-[13.5px]">
                <span className="text-ink-2">
                  <span className="num font-semibold text-ink">{done}</span> מתוך <span className="num">{total}</span> אבני דרך הושלמו
                </span>
                <span className="num font-mono text-[12px] text-ink-3" dir="ltr">
                  {pct}% MILESTONES
                </span>
              </div>
              {/* one segment per milestone, in sheet order */}
              <div className="flex gap-1" dir="rtl" role="img" aria-label={`${done} מתוך ${total} אבני דרך הושלמו`}>
                {roadmap.map((r) => (
                  <span key={r.id} title={`${r.id} · ${r.stage} · ${r.status || "ללא סטטוס"}`} className={cn("h-2.5 flex-1 rounded-full", TONE[r.tone].dot, r.tone !== "landed" && "opacity-70")} />
                ))}
              </div>
            </div>

            {active.length > 0 && (
              <div className="mt-6 border-t border-line pt-5">
                <p className="label mb-3">
                  <span dir="ltr">NOW FLYING</span> · עכשיו בעבודה {active.length > 1 && <span className="normal-case tracking-normal text-ink-3">(במקביל)</span>}
                </p>
                <div className="flex flex-wrap gap-2">
                  {active.map((r) => (
                    <span key={r.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-night-3/60 px-3 py-1.5 text-[13.5px]">
                      <span className={cn("size-1.5 rounded-full", TONE[r.tone].dot)} />
                      <span dir="ltr">{r.stage}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* ───────── 03 · ROADMAP ───────── */}
      <section>
        <SectionHead
          n="03"
          code="PRODUCT ROADMAP"
          title="מפת הדרכים"
          note={active.length > 1 ? `התהליך לא ליניארי: ${active.length} שלבים פעילים במקביל.` : undefined}
        />
        {total === 0 ? (
          <EmptyState title="מפת הדרכים ריקה" body="לשונית Product Roadmap לא נמצאה או שאין בה שורות." />
        ) : (
          <>
            {/* flight path overview */}
            <div className="panel mb-4 overflow-x-auto px-4 py-6 sm:px-6">
              <ol className="relative flex min-w-[720px] justify-between">
                <span className="absolute inset-x-4 top-[11px] h-px bg-gradient-to-l from-signal/70 via-line to-line" aria-hidden />
                {roadmap.map((r) => (
                  <li key={r.id} className="relative flex w-0 flex-1 flex-col items-center gap-2 text-center">
                    <span
                      className={cn(
                        "grid size-6 place-items-center rounded-full ring-4 ring-night-2",
                        r.tone === "landed" ? "bg-mint" : r.tone === "inflight" ? "bg-signal shadow-[0_0_14px_#FF6B2C]" : r.tone === "delayed" ? "bg-rose" : "border-2 border-dashed border-ink-3 bg-night-2",
                      )}
                    >
                      {r.tone === "inflight" && <span className="size-2 animate-blink rounded-full bg-white" />}
                    </span>
                    <span className="num font-mono text-[10px] text-ink-3" dir="ltr">
                      {r.id}
                    </span>
                    <span className="px-0.5 text-[11.5px] leading-tight text-ink-2" dir="ltr">
                      {r.stage}
                    </span>
                  </li>
                ))}
              </ol>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {roadmap.map((r) => (
                <article
                  key={r.id}
                  className={cn("panel flex flex-col p-5", r.tone === "inflight" && "border-signal/30", r.tone === "landed" && "opacity-90")}
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="num font-mono text-[11px] tracking-wider text-ink-3" dir="ltr">
                      {r.id}
                    </span>
                    <PriorityTag level={r.priorityLevel} raw={r.priority} />
                  </div>
                  <h3 className="text-[18px] font-bold" dir="ltr" style={{ textAlign: "right" }}>
                    {r.stage}
                  </h3>
                  <div className="mt-2">
                    <StatusChip tone={r.tone} label={r.status} />
                  </div>
                  {r.note && <p className="mt-3 text-[14px] leading-relaxed text-ink-2">{r.note}</p>}
                  {r.course && (
                    <p className="mt-auto flex items-center gap-1.5 pt-4 text-[12.5px] text-ink-3">
                      <Compass className="size-3.5 text-gold" />
                      {r.course}
                    </p>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </section>

      {/* ───────── 04 · COURSE → PRODUCT ───────── */}
      <section>
        <SectionHead n="04" code="COURSE TO PRODUCT" title="מהקורס למוצר" note="איך מתודולוגיות הקורס מיושמות ב-RIDY, לפי מפת הדרכים והרשומות בגיליון." />
        <div className="grid gap-4 lg:grid-cols-[1fr_1.2fr]">
          <div className="panel p-5 sm:p-6">
            <p className="label mb-4" dir="ltr">
              COURSE PATH
            </p>
            {courseRecords.length === 0 ? (
              <p className="text-sm text-ink-2">אין רשומות מסוג Course.</p>
            ) : (
              courseRecords.map((c) => (
                <ol key={c.id} className="relative space-y-4 border-s border-dashed border-line ps-5">
                  {splitCourse(c.content).map((s, i) => (
                    <li key={i} className="relative">
                      <span className="absolute -start-[25px] top-1.5 size-2.5 rounded-full bg-gold ring-4 ring-night-2" />
                      {s.label && <p className="text-[13px] font-semibold text-gold">{s.label}</p>}
                      <p className="text-[14.5px] leading-relaxed text-ink">{s.text}</p>
                    </li>
                  ))}
                </ol>
              ))
            )}
          </div>

          <div className="panel p-5 sm:p-6">
            <p className="label mb-4" dir="ltr">
              METHOD → PRODUCT STAGE
            </p>
            <ul className="divide-y divide-line">
              {courseGroups.map((g) => (
                <li key={g.link} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                  <span className="text-[14px] font-medium text-gold sm:w-44 sm:shrink-0">{g.link}</span>
                  <ArrowLeft className="hidden size-4 shrink-0 text-ink-3 sm:block" />
                  <span className="flex flex-wrap gap-1.5">
                    {g.items.map((r) => (
                      <span key={r.id} className="inline-flex items-center gap-1.5 rounded-full border border-line bg-night-3/50 px-2.5 py-1 text-[12.5px]">
                        <span className={cn("size-1.5 rounded-full", TONE[r.tone].dot)} />
                        <span dir="ltr">{r.stage}</span>
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {ideation.length > 0 && (
          <div className="mt-4 grid gap-3 md:grid-cols-2">
            {ideation.map((d) => (
              <article key={d.id} className="panel p-5">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-bold">{d.title}</h3>
                  <OriginBadges origins={d.origins} />
                </div>
                <Expandable text={d.content} lines={2} className="text-[14px] text-ink-2" />
                {d.source && <p className="mt-3 text-[12.5px] text-ink-3">{d.source}</p>}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* ───────── 05 · DECISION LOG ───────── */}
      <section>
        <SectionHead n="05" code="PRODUCT DECISION LOG" title="יומן החלטות מוצר" note="לכל רשומה מסומן המקור: משתמש, AI, מתודולוגיית הקורס או שילוב. הסימון נקרא מעמודת המקור בגיליון." />
        {decisions.length === 0 ? (
          <EmptyState title="אין עדיין רשומות" body="לשונית Product Decisions לא נמצאה או שאין בה שורות." />
        ) : (
          <DecisionLog decisions={decisions} />
        )}
      </section>

      {/* ───────── 06 · EVOLUTION ───────── */}
      <section>
        <SectionHead n="06" code="PRODUCT EVOLUTION" title="התפתחות המיזם" note="רשומות Evolution ו-Decision, בסדר שבו נכתבו בגיליון. תאריכים מוצגים כפי שתועדו." />
        {evolution.length === 0 ? (
          <EmptyState title="אין עדיין רשומות התפתחות" body="רשומות מסוג Evolution ו-Decision יופיעו כאן." />
        ) : (
          <ol className="relative">
            <span className="absolute inset-y-2 start-[17px] w-[2px] bg-gradient-to-b from-signal via-signal/30 to-transparent" aria-hidden />
            {evolution.map((d: Decision) => (
              <li key={d.id} className="relative pb-5 ps-12 last:pb-0">
                <span className={cn("absolute start-[9px] top-5 size-[18px] rounded-full ring-4 ring-space", typeStyle(d.type).dot)} />
                <div className="panel p-5">
                  <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span className="num font-mono text-[11px] text-ink-3" dir="ltr">
                      {d.date || "ללא תאריך"}
                    </span>
                    <span className={cn("rounded-full px-2 py-0.5 text-[11.5px] font-medium ring-1 ring-inset", typeStyle(d.type).chip)} dir="ltr">
                      {d.type}
                    </span>
                  </div>
                  <h3 className="text-[17px] font-bold">{d.title}</h3>
                  <Expandable text={d.content} lines={2} className="mt-1.5 text-[14.5px] text-ink-2" />
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* ───────── 07 · NEXT ───────── */}
      <section>
        <SectionHead n="07" code="WHAT'S NEXT" title="מה הלאה?" note="נגזר ממפת הדרכים: קודם עדיפות גבוהה, אחר כך לפי סטטוס. שלבים שהושלמו לא מוצגים." />
        {next.length === 0 ? (
          <EmptyState title="כל אבני הדרך הושלמו" body="אין שלבים פתוחים במפת הדרכים." />
        ) : (
          <ol className="grid gap-3 md:grid-cols-2">
            {next.map((r, i) => (
              <li key={r.id} className={cn("panel flex gap-4 p-5", i === 0 && "border-signal/40 bg-signal/[.05]")}>
                <span className={cn("num font-mono text-[28px] font-bold leading-none", i === 0 ? "text-signal" : "text-ink-3")}>{String(i + 1).padStart(2, "0")}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-bold" dir="ltr">
                      {r.stage}
                    </h3>
                    <PriorityTag level={r.priorityLevel} raw={r.priority} />
                  </div>
                  <div className="mt-1.5">
                    <StatusChip tone={r.tone} label={r.status} />
                  </div>
                  {r.note && <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{r.note}</p>}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* ───────── 08 · SUCCESS ───────── */}
      <section>
        <SectionHead n="08" code="NORTH STAR METRIC" title="מדד ההצלחה" />
        <div className="relative overflow-hidden rounded-[28px] border border-line bg-gradient-to-br from-night-3 via-night-2 to-night p-6 sm:p-10">
          <div className="pointer-events-none absolute -bottom-24 end-0 h-64 w-[50%] rounded-full bg-sky/10 blur-[90px]" />
          <div className="relative grid gap-8 md:grid-cols-[1.4fr_1fr] md:items-center">
            <div>
              <Target className="size-6 text-signal" />
              <p className="mt-4 text-[22px] font-bold leading-snug sm:text-[28px]">{project?.northStar || "מדד ההצלחה עוד לא הוגדר בגיליון."}</p>
              {metricsStage?.note && <p className="mt-3 text-[14.5px] text-ink-2">{metricsStage.note}</p>}
            </div>
            <div className="rounded-2xl border border-dashed border-white/15 p-5 text-center">
              <p className="font-mono text-[11px] tracking-[0.2em] text-ink-3" dir="ltr">
                SHARED RIDES COMPLETED
              </p>
              <p className="mt-3 font-mono text-[44px] font-bold leading-none text-ink-3" dir="ltr" aria-label="לא נמדד">
                — —
              </p>
              <p className="mt-3 text-[13.5px] text-ink-2">המדד הוגדר, ואין עדיין נתוני מדידה. ערך יוצג כאן רק כשיגיעו נתונים אמיתיים מהמוצר.</p>
              {metricsStage && (
                <div className="mt-3 flex justify-center">
                  <StatusChip tone={metricsStage.tone} label={metricsStage.status} />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
