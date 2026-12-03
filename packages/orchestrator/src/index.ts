/**
 * @sprintforge/orchestrator — the Agent SDK runtime: runs specialists, handles
 * gates and modes, budgets and resume (build-plan Phase 5).
 */
export const packageName = '@sprintforge/orchestrator';

export {
  buildPrompt,
  delegate,
  EscalationError,
  type DelegateDeps,
  type TaskSpec,
} from './delegate.js';
export { gateSummary } from './gate-summary.js';
export { buildIntake, type BuiltIntake, type IntakeInput } from './intake.js';
export {
  HeadlessInteraction,
  type GateDecision,
  type Interaction,
  type Question,
} from './interaction.js';
export { Orchestrator, type OrchestratorOptions, type RunOutcome } from './pipeline.js';
export {
  initProject,
  openProject,
  recordAssumption,
  writeJsonFile,
  type Project,
} from './project.js';
export {
  ScriptedRunner,
  type ScriptedHandler,
  type ScriptedTurn,
} from './runner/scripted-runner.js';
export { fromResultMessage, SdkAgentRunner, type SdkRunnerOptions } from './runner/sdk-runner.js';
export type { AgentRunner, AgentRunRequest, AgentRunResult } from './runner/types.js';
export {
  analyzeChange,
  applyChange,
  autopilotDecision,
  closeDeliveredChanges,
  decideProposedChange,
  runChangeRequest,
  type ChangeDecision,
  type ChangeOutcome,
} from './changes.js';
export { rollback, type RollbackResult } from './rollback.js';
export { runHotfix, nextPatch, type HotfixOptions, type HotfixOutcome } from './hotfix.js';
export {
  finishRelease,
  latestReleaseTag,
  readPendingRelease,
  type PendingRelease,
} from './release.js';
export type { CommandRunner } from './sprint/dev-test.js';
export { loadSprintRun, sprintDir, type SprintRun } from './sprint/sprint-run.js';
export { readConfig } from './project.js';
export { computeTraceability, QaTestsSchema, writeTraceability } from './trace.js';
