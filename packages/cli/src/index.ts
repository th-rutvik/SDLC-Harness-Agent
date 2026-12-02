/**
 * @sprintforge/cli — the `sprintforge` command (build-plan Phase 5).
 */
export const packageName = '@sprintforge/cli';
export const binName = 'sprintforge';

export { createProgram, defaultDeps, type CliDeps } from './program.js';
export { modelAccessProblem, resolvePluginDir } from './environment.js';
export { describeOutcome } from './output.js';
