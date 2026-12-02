import type { RunOutcome } from '@sprintforge/orchestrator';

/** One readable line per run outcome, with the next step to take. */
export function describeOutcome(outcome: RunOutcome): string {
  switch (outcome.status) {
    case 'awaiting_gate':
      return `Waiting for approval at ${outcome.gate}. Review the artifacts, then run "sprintforge approve" and "sprintforge resume".`;
    case 'change_requested':
      return `Changes requested at ${outcome.gate}. Change requests arrive in build-plan Phase 7; edit the artifacts, then resume.`;
    case 'reached_sprint':
      return `Roadmap approved. Ready for sprint ${String(outcome.sprint)} (the sprint engine arrives in build-plan Phase 6).`;
    case 'blocked':
      return `Blocked: ${outcome.reason}`;
    case 'budget_paused':
      return `Paused: the AI budget is used up ($${outcome.spentUsd.toFixed(2)}). Raise it with "sprintforge budget <usd>".`;
    case 'maintenance':
      return 'Released. The project is in maintenance.';
  }
}
