/** Response shapes of `@sprintforge/server` (kept in step with packages/server). */

export type GateId = 'G1' | 'G2' | 'G3' | 'G4' | 'G5' | 'G6';
export type Mode = 'supervised' | 'checkpoint' | 'autopilot';

export interface StateDescription {
  state: string;
  sprintPhase: string | null;
  sprint: number | null;
  status: 'RUNNING' | 'BLOCKED' | 'BUDGET_PAUSED' | 'CHANGE_REQUEST';
  pendingGate: GateId | null;
}

export interface RunStatus {
  project: boolean;
  running: boolean;
  state: StateDescription | null;
  mode: Mode | null;
  spentUsd: number;
  lastOutcome: { status: string; gate?: GateId; reason?: string } | null;
  lastError: string | null;
}

export interface PendingGate {
  gate: GateId;
  summary: string;
}

export interface ForgeEvent {
  at: string;
  from: string;
  to: string;
  by: string;
  summary: string;
  gate?: string | null;
  decision?: string | null;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  summary: string;
  cr?: string | null;
}

export interface ArtifactSummary {
  path: string;
  artifact: string;
  version: string;
  status: string;
}

/** An artifact's front matter and body (front matter carries no file path). */
export interface Artifact {
  meta: Omit<ArtifactSummary, 'path'> & { changelog: ChangelogEntry[] };
  body: string;
}

export type TicketStatus =
  | 'todo'
  | 'ready'
  | 'in_progress'
  | 'in_review'
  | 'changes_requested'
  | 'dev_tested'
  | 'in_qa'
  | 'done'
  | 'blocked'
  | 'stale';

export interface Ticket {
  id: string;
  type: string;
  title: string;
  description: string;
  acceptanceCriteria: string[];
  linkedRequirements: string[];
  repo: string;
  service: string;
  assignee: string;
  storyPoints: number;
  priority: 'P0' | 'P1' | 'P2';
  sprint: number | null;
  dependsOn: string[];
  status: TicketStatus;
  branch: string | null;
  prUrl: string | null;
  changeRequest: string | null;
  history: { at: string; by: string; event: string; note: string }[];
}

export interface SprintRun {
  sprint: number;
  tickets: string[];
  worktrees: Record<string, { branch: string; path: string }>;
  merged: string[];
  reviews: Record<string, { verdict: 'approved' | 'changes_requested'; majors: number }>;
  devTest: Record<string, { passed: boolean; steps: Record<string, string> }>;
  measurements: Record<string, number | undefined>;
  tests?: { id: string; result: 'pass' | 'fail' | 'not_run'; requirements: string[] }[];
}

export interface Sprint {
  sprint: number;
  dir: string;
  files: string[];
  run: SprintRun;
}

export interface ChangeMeta {
  id: string;
  status: 'proposed' | 'approved' | 'rejected' | 'done';
  classification: 'MAJOR' | 'MINOR' | 'PATCH';
  requestedBy: string;
  requestedAt: string;
  targetSprint: number | null;
  title: string;
  artifactBumps?: { artifact: string; to?: string }[];
}

export interface Change {
  meta: ChangeMeta;
  body: string;
}

export interface TraceRow {
  id: string;
  priority: 'must' | 'should' | 'could' | 'wont';
  tickets: string[];
  prs: string[];
  tests: { id: string; result: 'pass' | 'fail' | 'not_run' }[];
  demoSprint: number | null;
}

export interface TraceReport {
  trace: { requirements: TraceRow[]; updatedAt: string };
  gaps: { noTicket: string[]; noTest: string[]; failing: string[] };
}

export interface UsageReport {
  summary: {
    totalUsd: number;
    byAgent: Record<string, number>;
    bySprint: Record<string, number>;
    byTicket: Record<string, number>;
    estimated: boolean;
  };
  records: {
    at: string;
    agent: string;
    model: string | null;
    ticket: string | null;
    sprint: number | null;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    estimated: boolean;
  }[];
}

export interface Settings {
  config: {
    sprintCapacity: number;
    buildOrder: 'parallel' | 'backend-first';
    maxReviewLoops: number;
    thresholds: Record<string, number>;
    models: Record<string, string>;
    budgets: { runUsd: number | null; sprintUsd: number | null; warnAtPct: number };
    integrations: Record<string, unknown>;
  };
  toolchain: Record<string, unknown> | null;
  stackPacks: string[];
  agents: string[];
}

export interface Baseline {
  name: string;
  gate: string | null;
  createdAt: string;
  artifacts: Record<string, string>;
  commit: string | null;
}
