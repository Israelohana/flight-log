import type { Metadata } from "next";
import { ArrowLeft, Rocket } from "lucide-react";
import { getFlightData } from "@/lib/data";
import { listScreens } from "@/lib/screens";
import type { Priority, StatusTone } from "@/lib/types";
import { EmptyState, StatusChip, TONE, cn } from "@/components/ui";
import { DecisionLog, Expandable, NextList, OriginBadges, ProductGallery, RoadmapExplorer } from "@/components/flagship-client";
import { typeStyle } from "@/components/flagship-style";
import { Phone } from "@/components/phone";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "פרויקט הדגל" };

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2, none: 3 };
const TONE_RANK: Record<StatusTone, number> = { delayed: 0, inflight: 1, boarding: 2, unknown: 3, landed: 4 };

function Head({ n, title, note }: { n: string; title: string; note?: string }) {
  return (
    <div className="mb-6">
      <div className="flex items-baseline gap-3">
        <span className="num font-mono text-[14px] text-signal">{n}</span>
        <h2 className="text-[24px] font-bold tracking-tight sm:text-[30px]">{title}</h2>
      </div>
      {note && <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-ink-2">{note}</p>}
    </div>
  );
}

/** "Xcode + Claude; ChatGPT לחשיבה מוצרית" → [{tool: "Xcode"}, {tool: "Claude"}, {tool: "ChatGPT", note: "לחשיבה מוצרית"}] */
function stackParts(stack: string) {
  return stack
    .split(/[+;,،]|\s\/\s/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const m = s.match(/^([A-Za-z0-9][A-Za-z0-9.\- ]*?)(?:\s+([֐-׿].*))?$/);
      return m ? { tool: m[1], note: m[2] ?? "" } : { tool: s, note: "" };
    });
}

/** "מפגש 1: עבודה עם AI; מפגש 2: …" → [{label, text}] */
function splitCourse(content: string) {
  return content
    .split(/;|\n/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const i = s.indexOf(":");
      return i > 0 ? { label: s.slice(0, i).trim(), text: s.slice(i + 1).trim().replace(/\.$/, "") } : { label: "", text: s };
    });
}

export default async function FlagshipPage() {
  const [{ flagship, source }, screens] = await Promise.all([getFlightData(), listScreens()]);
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
        <EmptyState icon={<Rocket className="size-6" />} title="לא נמצאו לשוניות פרויקט הדגל" body="העמוד מחפש בגיליון לשוניות בשם Flagship Project, Product Roadmap ו-Product Decisions." />
      </div>
    );
  }

  /* ───── derived from the sheet ───── */
  const total = roadmap.length;
  const count = (t: StatusTone) => roadmap.filter((r) => r.tone === t).length;
  const done = count("landed");
  const legend = [
    { tone: "landed" as StatusTone, n: done, label: "הושלמו" },
    { tone: "inflight" as StatusTone, n: count("inflight"), label: "בתהליך" },
    { tone: "boarding" as StatusTone, n: count("boarding"), label: "מתוכננים" },
    { tone: "delayed" as StatusTone, n: count("delayed"), label: "תקועים" },
  ];
  const active = roadmap.filter((r) => r.tone === "inflight" || r.tone === "delayed");
  const next = roadmap
    .filter((r) => r.tone !== "landed")
    .sort((a, b) => PRIORITY_RANK[a.priorityLevel] - PRIORITY_RANK[b.priorityLevel] || TONE_RANK[a.tone] - TONE_RANK[b.tone] || a.row - b.row);

  const byType = (t: string) => decisions.filter((d) => d.type.trim().toLowerCase() === t);
  const courseSteps = byType("course").flatMap((c) => splitCourse(c.content));
  const ideation = byType("ideation");
  const evolution = decisions.filter((d) => ["evolution", "decision"].includes(d.type.trim().toLowerCase()));

  const courseGroups: { link: string; items: typeof roadmap }[] = [];
  roadmap.forEach((r) => {
    const link = r.course || "ללא קשר מוגדר";
    const g = courseGroups.find((x) => x.link === link);
    if (g) g.items.push(r);
    else courseGroups.push({ link, items: [r] });
  });

  const metricsStage = roadmap.find((r) => /metric|מדידה|מדד/i.test(`${r.stage} ${r.course}`));
  const problem = project?.problem.replace(/^השערה\s*:\s*/, "") ?? "";
  const heroFront = screens[0];
  const heroBack = screens.find((s) => /פרטי מסלול/.test(s.title)) ?? screens[1];

  return (
    <div className="space-y-16 pb-4 sm:space-y-20">
      {/* ───────── 01 · OVERVIEW & SHOWCASE ───────── */}
      <section className="flex flex-col gap-10 sm:gap-12">
        {/* hero */}
        <div className="relative order-1 overflow-hidden rounded-[28px] border border-white/[.06] bg-gradient-to-b from-night-2/90 to-night/40">
          <div className="pointer-events-none absolute -top-48 start-[-10%] h-96 w-[60%] rounded-full bg-signal/15 blur-[120px]" />
          <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[1fr_400px] lg:items-center lg:gap-12 lg:py-8">
            <div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                {project?.status && <StatusChip tone={project.tone} label={project.status} className="whitespace-nowrap" />}
                <span className="text-[13.5px] text-ink-2">
                  פרויקט הדגל{project?.updatedAt && <> · עודכן <span className="num">{project.updatedAt}</span></>}
                </span>
              </div>

              <h1 className="mt-5 text-[60px] font-black leading-[.92] tracking-[-0.03em] sm:text-[96px]" dir="ltr" style={{ textAlign: "right" }}>
                {project?.name || "—"}
              </h1>
              {project?.tagline && (
                <p className="mt-2 text-[22px] font-semibold text-signal-2 sm:text-[28px]" dir="ltr" style={{ textAlign: "right" }}>
                  {project.tagline}
                </p>
              )}
              {project?.vision && <p className="mt-4 max-w-lg text-[17px] leading-relaxed text-ink-2 sm:text-[19px]">{project.vision}</p>}

              {project && (
                <dl className="mt-7 grid max-w-xl grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-3 border-t border-white/[.07] pt-5 text-[14.5px]">
                  {project.audience && (
                    <>
                      <dt className="whitespace-nowrap text-ink-3">קהל יעד</dt>
                      <dd className="text-ink">{project.audience}</dd>
                    </>
                  )}
                  {project.stack && (
                    <>
                      <dt className="whitespace-nowrap text-ink-3">כלים</dt>
                      <dd className="flex flex-wrap items-center gap-1.5">
                        {stackParts(project.stack).map((p) => (
                          <span key={p.tool} className="inline-flex items-center gap-1.5 rounded-md border border-white/10 bg-white/[.04] px-2 py-0.5 text-[13.5px]">
                            <span dir="ltr" className="font-medium text-ink">
                              {p.tool}
                            </span>
                            {p.note && <span className="text-ink-2">{p.note}</span>}
                          </span>
                        ))}
                      </dd>
                    </>
                  )}
                  {project.goal && (
                    <>
                      <dt className="whitespace-nowrap text-ink-3">יעד לסוף הקורס</dt>
                      <dd className="text-ink">{project.goal}</dd>
                    </>
                  )}
                  {project.extras.map((x) => (
                    <div key={x.label} className="contents">
                      <dt className="whitespace-nowrap text-ink-3">{x.label}</dt>
                      <dd className="text-ink">{x.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>

            {heroFront && (
              <div className="relative hidden h-[540px] lg:block" aria-hidden={false}>
                {heroBack && heroBack !== heroFront && (
                  <Phone src={heroBack.src} alt={`RIDY — ${heroBack.title}`} className="absolute end-0 top-10 w-[200px] rotate-[7deg] opacity-60" />
                )}
                <Phone src={heroFront.src} alt={`RIDY — ${heroFront.title}`} eager className="absolute start-6 top-0 w-[248px] -rotate-[3deg]" />
              </div>
            )}
          </div>
        </div>

        {/* HMW + problem + validation, one shared area */}
        {project && (
          <div className="order-3 grid gap-8 lg:order-2 lg:grid-cols-[1.35fr_1fr] lg:gap-12">
            <div className="border-s-2 border-signal ps-5">
              <p className="text-[14px] font-medium text-signal-2">שאלת HMW</p>
              <p className="mt-2 text-[20px] font-medium leading-relaxed sm:text-[24px]">{project.hmw || "—"}</p>
            </div>
            <dl className="space-y-4 text-[15px]">
              {problem && (
                <div>
                  <dt className="text-[14px] text-ink-3">השערת הבעיה</dt>
                  <dd className="mt-1 leading-relaxed text-ink">{problem}</dd>
                </div>
              )}
              <div>
                <dt className="flex items-center gap-2 text-[14px] text-ink-3">
                  <span className="size-1.5 rounded-full bg-gold" />
                  סטטוס אימות
                </dt>
                <dd className="mt-1 leading-relaxed text-ink">{project.validation || "לא צוין"}</dd>
              </div>
            </dl>
          </div>
        )}

        {/* product screens */}
        <div className="order-2 lg:order-3">
          <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-[20px] font-bold sm:text-[22px]">מסכים מהמוצר</h2>
            <p className="text-[14px] text-ink-2">צילומי מסך אמיתיים מאב הטיפוס שבפיתוח ב-Xcode. לחיצה מגדילה.</p>
          </div>
          {screens.length ? (
            <ProductGallery screens={screens} />
          ) : (
            <p className="text-[14.5px] text-ink-2">אין עדיין צילומי מסך. מוסיפים קבצים לתיקייה public/ridy בפרויקט.</p>
          )}
        </div>
      </section>

      {/* ───────── 02 · PROGRESS ───────── */}
      <section>
        <Head n="02" title="התקדמות" />
        {total === 0 ? (
          <EmptyState title="אין עדיין אבני דרך" body="הוסיפו שורות ללשונית Product Roadmap." />
        ) : (
          <div className="rounded-2xl border border-white/[.07] bg-night-2/50 p-5 sm:p-7">
            <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
              <div>
                <p className="num leading-none">
                  <span className="text-[52px] font-bold">{done}</span>
                  <span className="text-[24px] text-ink-3"> / {total}</span>
                </p>
                <p className="mt-2 text-[15px] text-ink-2">אבני דרך הושלמו</p>
              </div>
              <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[14px]">
                {legend.map((l) => (
                  <li key={l.tone} className={cn("flex items-center gap-2 whitespace-nowrap", l.n === 0 ? "text-ink-3" : "text-ink-2")}>
                    <span className={cn("size-2 rounded-full", TONE[l.tone].dot, l.n === 0 && "opacity-40")} />
                    <span className="num font-semibold text-ink">{l.n}</span> {l.label}
                  </li>
                ))}
              </ul>
            </div>
            <div className="mt-5 flex gap-1" role="img" aria-label={`${done} מתוך ${total} אבני דרך הושלמו`}>
              {roadmap.map((r) => (
                <span key={r.id} title={`${r.stage} · ${r.status || "ללא סטטוס"}`} className={cn("h-2 flex-1 rounded-full", r.tone === "landed" ? "bg-mint" : r.tone === "inflight" ? "bg-signal/70" : r.tone === "delayed" ? "bg-rose" : "bg-white/10")} />
              ))}
            </div>
            {active.length > 0 && (
              <p className="mt-5 text-[14.5px] leading-relaxed text-ink-2">
                <span className="text-ink">{active.length > 1 ? `${active.length} שלבים פעילים במקביל:` : "בעבודה עכשיו:"}</span>{" "}
                {active.map((r, i) => (
                  <span key={r.id}>
                    <span dir="ltr" className="text-ink">
                      {r.stage}
                    </span>
                    {i < active.length - 1 && <span className="text-ink-3"> · </span>}
                  </span>
                ))}
              </p>
            )}
            <p className="mt-4 text-[13.5px] text-ink-3">המדד סופר אבני דרך מתוך מפת הדרכים. הוא לא מודד השלמת קוד או מוכנות להשקה.</p>
          </div>
        )}
      </section>

      {/* ───────── 03 · ROADMAP ───────── */}
      <section>
        <Head n="03" title="מפת הדרכים" note={active.length > 1 ? "התהליך לא ליניארי: חלק מהשלבים רצים במקביל. לחיצה על שלב מציגה את הפרטים שלו." : "לחיצה על שלב מציגה את הפרטים שלו."} />
        {total === 0 ? <EmptyState title="מפת הדרכים ריקה" body="לשונית Product Roadmap לא נמצאה או שאין בה שורות." /> : <RoadmapExplorer items={roadmap} />}
      </section>

      {/* ───────── 04 · NEXT ───────── */}
      <section>
        <Head n="04" title="מה הלאה" note="נגזר ממפת הדרכים: קודם עדיפות גבוהה, אחר כך לפי סטטוס." />
        {next.length === 0 ? <p className="text-ink-2">כל אבני הדרך הושלמו.</p> : <NextList items={next} />}
      </section>

      {/* ───────── 05 · COURSE → PRODUCT ───────── */}
      <section>
        <Head n="05" title="מהקורס למוצר" note="איך מתודולוגיות הקורס מיושמות ב-RIDY." />
        {courseSteps.length > 0 && (
          <ol className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {courseSteps.map((s, i) => (
              <li key={i} className="border-t-2 border-gold/60 pt-3">
                {s.label && <p className="text-[14px] font-semibold text-gold">{s.label}</p>}
                <p className="mt-0.5 text-[15px] leading-relaxed text-ink">{s.text}</p>
              </li>
            ))}
          </ol>
        )}
        <ul className="grid gap-x-10 divide-y divide-white/[.06] lg:grid-cols-2 lg:divide-y-0">
          {courseGroups.map((g) => (
            <li key={g.link} className="flex flex-wrap items-center gap-x-3 gap-y-2 border-white/[.06] py-3 lg:border-b">
              <span className="min-w-28 text-[14.5px] text-ink-2">{g.link}</span>
              <ArrowLeft className="size-3.5 text-ink-3" />
              {g.items.map((r) => (
                <span key={r.id} className="inline-flex items-center gap-1.5 text-[14px]">
                  <span className={cn("size-1.5 rounded-full", TONE[r.tone].dot)} />
                  <span dir="ltr">{r.stage}</span>
                </span>
              ))}
            </li>
          ))}
        </ul>
        {ideation.length > 0 && (
          <div className="mt-8 grid gap-6 md:grid-cols-2">
            {ideation.map((d) => (
              <div key={d.id}>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-[16px] font-semibold">{d.title}</h3>
                  <OriginBadges origins={d.origins} />
                </div>
                <Expandable text={d.content} lines={2} className="mt-1.5 text-[14.5px] text-ink-2" />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* ───────── 06 · EVOLUTION ───────── */}
      <section>
        <Head n="06" title="התפתחות המיזם" note="רשומות Evolution ו-Decision מהגיליון, בסדר שבו נכתבו. תאריכים כפי שתועדו." />
        {evolution.length === 0 ? (
          <p className="text-ink-2">אין עדיין רשומות התפתחות.</p>
        ) : (
          <ol className="relative">
            <span className="absolute inset-y-2 start-[5px] w-px bg-white/10" aria-hidden />
            {evolution.map((d) => (
              <li key={d.id} className="relative pb-6 ps-8 last:pb-0">
                <span className={cn("absolute start-0 top-[7px] size-[11px] rounded-full ring-4 ring-space", typeStyle(d.type).dot)} />
                <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-3">
                  <span className="num" dir="ltr">
                    {d.date || "ללא תאריך"}
                  </span>
                  <span>·</span>
                  <span dir="ltr">{d.type}</span>
                </p>
                <h3 className="mt-0.5 text-[16px] font-semibold">{d.title}</h3>
                <Expandable text={d.content} lines={2} className="mt-1 max-w-3xl text-[14.5px] text-ink-2" />
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* ───────── 07 · DECISION LOG ───────── */}
      <section>
        <Head n="07" title="יומן החלטות מוצר" note="לכל רשומה מסומן המקור: משתמש, AI, מתודולוגיית הקורס או שילוב, לפי עמודת המקור בגיליון." />
        {decisions.length === 0 ? <p className="text-ink-2">לשונית Product Decisions לא נמצאה או שאין בה שורות.</p> : <DecisionLog decisions={decisions} />}
      </section>

      {/* ───────── 08 · SUCCESS ───────── */}
      <section>
        <Head n="08" title="מדד ההצלחה" />
        <div className="grid gap-6 rounded-2xl border border-white/[.07] bg-gradient-to-br from-night-3/70 to-night-2/40 p-6 sm:p-8 md:grid-cols-[1fr_auto] md:items-center">
          <div>
            <p className="text-[13.5px] font-medium text-signal-2">North Star Metric</p>
            <p className="mt-2 text-[22px] font-bold leading-snug sm:text-[26px]">{project?.northStar || "מדד ההצלחה עוד לא הוגדר בגיליון."}</p>
            {metricsStage?.note && <p className="mt-2 text-[14.5px] text-ink-2">{metricsStage.note}</p>}
          </div>
          <div className="md:text-center">
            <span className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/15 px-4 py-2 text-[14px] text-ink-2">
              <span className="size-1.5 rounded-full bg-ink-3" />
              עדיין לא נמדד
            </span>
            <p className="mt-2 max-w-56 text-[13px] text-ink-3 md:mx-auto">ערך יוצג כאן רק כשיגיעו נתונים אמיתיים מהמוצר.</p>
          </div>
        </div>
      </section>
    </div>
  );
}
