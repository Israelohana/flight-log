export type StatusTone = "landed" | "inflight" | "boarding" | "delayed" | "unknown";

export type Extra = { label: string; value: string };

export type LogEntry = {
  id: string;
  row: number;
  title: string;
  date: string; // raw as written in the sheet
  dateValue: number | null; // epoch ms, if parseable
  week: number | null;
  tool: string;
  status: string;
  tone: StatusTone;
  description: string;
  request: string;
  worked: string;
  notWorked: string;
  changed: string;
  learned: string;
  link: string;
  extras: Extra[];
};

export type Milestone = { label: string; done: boolean };

export type Goal = {
  id: string;
  row: number; // sheet row, for writing milestones back
  title: string;
  metric: string;
  status: string;
  tone: StatusTone;
  progress: number | null; // only when the sheet has an explicit percentage
  why: string;
  notes: string;
  milestones: Milestone[];
  target: string;
  extras: Extra[];
};

export type Debrief = {
  id: string;
  week: number | null;
  label: string;
  dates: string;
  tried: string;
  stuck: string;
  learned: string;
  next: string;
  extras: Extra[];
};

export type SourceState =
  | { kind: "live"; fetchedAt: string; tabs: string[] }
  | { kind: "demo"; reason: "not-configured" }
  | { kind: "error"; message: string };

export type FlightData = {
  source: SourceState;
  entries: LogEntry[];
  goals: Goal[];
  debriefs: Debrief[];
  flagship: Flagship;
  courseWeek: number;
};

/* ───────── Flagship project (RIDY) ───────── */

export type Project = {
  name: string;
  tagline: string;
  vision: string;
  problem: string;
  hmw: string;
  audience: string;
  status: string;
  tone: StatusTone;
  stack: string;
  goal: string;
  northStar: string;
  validation: string;
  updatedAt: string;
  /** keys in the sheet that the page doesn't know yet, shown as-is */
  extras: Extra[];
};

export type Priority = "high" | "medium" | "low" | "none";

export type RoadmapItem = {
  id: string;
  row: number;
  stage: string;
  status: string;
  tone: StatusTone;
  course: string;
  note: string;
  priority: string;
  priorityLevel: Priority;
  extras: Extra[];
};

/** Who a decision came from, read from its source cell. */
export type Origin = "user" | "ai" | "course";

export type Decision = {
  id: string;
  row: number;
  date: string;
  type: string;
  title: string;
  content: string;
  source: string;
  origins: Origin[];
  extras: Extra[];
};

export type Flagship = {
  project: Project | null;
  roadmap: RoadmapItem[];
  decisions: Decision[];
  /** which of the three tabs were found in the sheet */
  found: { flagship: boolean; roadmap: boolean; decisions: boolean };
};
