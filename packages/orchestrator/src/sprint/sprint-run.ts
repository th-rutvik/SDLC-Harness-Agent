import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { forgePaths, type QualityMeasurements } from '@sprintforge/core';

import { writeJsonFile } from '../project.js';
import type { DevTestResult } from './dev-test.js';

/** Per-sprint working state, persisted in `.forge/sprints/sprint-N/run.json` so a sprint can resume. */
export interface SprintRun {
  sprint: number;
  tickets: string[];
  contractVersion: string | null;
  worktrees: Record<string, { branch: string; path: string }>;
  devTest: Record<string, DevTestResult>;
  reviews: Record<string, { verdict: 'approved' | 'changes_requested'; majors: number }>;
  merged: string[];
  measurements: QualityMeasurements;
  /** QA results with the requirements each test verifies (for TRACEABILITY.json). */
  tests?: { id: string; result: 'pass' | 'fail' | 'not_run'; requirements: string[] }[];
}

export const sprintDir = (sprint: number): string =>
  join(forgePaths.sprints, `sprint-${String(sprint)}`);

const runPath = (root: string, sprint: number) => join(root, sprintDir(sprint), 'run.json');

export async function loadSprintRun(root: string, sprint: number): Promise<SprintRun> {
  try {
    return JSON.parse(await readFile(runPath(root, sprint), 'utf8')) as SprintRun;
  } catch {
    return {
      sprint,
      tickets: [],
      contractVersion: null,
      worktrees: {},
      devTest: {},
      reviews: {},
      merged: [],
      measurements: {},
    };
  }
}

export async function saveSprintRun(root: string, run: SprintRun): Promise<void> {
  await writeJsonFile(runPath(root, run.sprint), run);
}
