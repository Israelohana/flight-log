import "server-only";
import { unstable_cache } from "next/cache";
import { demoDebrief, demoGoals, demoLog } from "./demo";
import { parseDate, toDebriefs, toDecisions, toEntries, toGoals, toProject, toRoadmap, weekOf } from "./normalize";
import { readTabs, sheetsConfigured, type TabKey } from "./sheets";
import type { FlightData, Flagship } from "./types";

export const SHEET_TAG = "flight-sheet";

function courseStart() {
  return parseDate(process.env.COURSE_START ?? "2026-11-09") ?? Date.UTC(2026, 10, 9);
}

const fetchSheet = unstable_cache(
  async () => {
    const { tabs, found, values } = await readTabs();
    return { tabs, found, values, fetchedAt: new Date().toISOString() };
  },
  ["flight-sheet-v2"],
  { revalidate: 60, tags: [SHEET_TAG] },
);

async function readSnapshot() {
  // Local design work only: render a saved copy of the sheet without Google credentials.
  const file = process.env.SHEET_SNAPSHOT_FILE;
  if (!file) return null;
  const { readFile } = await import("node:fs/promises");
  return JSON.parse(await readFile(file, "utf8")) as { tabs: string[]; values: Partial<Record<TabKey, string[][]>> };
}

/** The flagship page reads only what the sheet holds: no demo content, nothing kept in code. */
function toFlagship(values: Partial<Record<TabKey, string[][]>>, found: TabKey[]): Flagship {
  return {
    project: toProject(values.flagship ?? []),
    roadmap: toRoadmap(values.roadmap ?? []),
    decisions: toDecisions(values.decisions ?? []),
    found: { flagship: found.includes("flagship"), roadmap: found.includes("roadmap"), decisions: found.includes("decisions") },
  };
}

const NO_FLAGSHIP: Flagship = { project: null, roadmap: [], decisions: [], found: { flagship: false, roadmap: false, decisions: false } };

export async function getFlightData(): Promise<FlightData> {
  const start = courseStart();
  const courseWeek = weekOf(Date.now(), start) ?? 1;

  const snap = await readSnapshot();
  if (snap) {
    return {
      source: { kind: "live", fetchedAt: new Date().toISOString(), tabs: snap.tabs },
      entries: toEntries(snap.values.log ?? [], start),
      goals: toGoals(snap.values.goals ?? []),
      debriefs: toDebriefs(snap.values.debrief ?? []),
      flagship: toFlagship(snap.values, (Object.keys(snap.values) as TabKey[]).filter((k) => snap.values[k]?.length)),
      courseWeek,
    };
  }

  if (!sheetsConfigured()) {
    return {
      source: { kind: "demo", reason: "not-configured" },
      entries: toEntries(demoLog, start),
      goals: toGoals(demoGoals),
      debriefs: toDebriefs(demoDebrief),
      flagship: NO_FLAGSHIP,
      courseWeek,
    };
  }

  try {
    const { tabs, found, values, fetchedAt } = await fetchSheet();
    return {
      source: { kind: "live", fetchedAt, tabs },
      entries: toEntries(values.log, start),
      goals: toGoals(values.goals),
      debriefs: toDebriefs(values.debrief),
      flagship: toFlagship(values, found),
      courseWeek,
    };
  } catch (e) {
    return {
      source: { kind: "error", message: e instanceof Error ? e.message : "שגיאה לא ידועה" },
      entries: [],
      goals: [],
      debriefs: [],
      flagship: NO_FLAGSHIP,
      courseWeek,
    };
  }
}
