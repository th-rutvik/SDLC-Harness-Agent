import type { SprintStep } from './context.js';
import { build, contractLock, devTest, integration, planning } from './plan-build.js';
import { demo, prReview, qa, retro } from './review-finish.js';

/** Work for each sprint phase (§15). SPRINT_REVIEW is gate G5, handled by the pipeline. */
export const SPRINT_STEPS: Readonly<Record<string, SprintStep>> = {
  PLANNING: planning,
  CONTRACT_LOCK: contractLock,
  BUILD: build,
  INTEGRATION: integration,
  DEV_TEST: devTest,
  PR_REVIEW: prReview,
  QA: qa,
  DEMO: demo,
  RETRO: retro,
};
