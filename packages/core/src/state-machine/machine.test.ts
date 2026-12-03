import { describe, expect, it } from 'vitest';

import type { DeliveryMode } from '../schemas/common.js';
import { describeSnapshot } from './describe.js';
import type { ForgeMachineEvent as ForgeEvent, ForgeInput } from './machine.js';
import { createForgeActor, type ForgeActor } from './persistence.js';

const where = (actor: ForgeActor) => describeSnapshot(actor.getSnapshot());

function start(input: Partial<ForgeInput> & { mode: DeliveryMode }): ForgeActor {
  return createForgeActor(input);
}

function send(actor: ForgeActor, ...events: (ForgeEvent | ForgeEvent['type'])[]): ForgeActor {
  for (const e of events) actor.send(typeof e === 'string' ? ({ type: e } as ForgeEvent) : e);
  return actor;
}

/** Drives a supervised run from INTAKE to the first sprint's PLANNING. */
function toFirstSprint(actor: ForgeActor, totalSprints = 2): ForgeActor {
  send(actor, { type: 'SET_PLAN', totalSprints });
  send(
    actor,
    'NEXT',
    'NEXT',
    'APPROVE',
    'NEXT',
    'APPROVE',
    'NEXT',
    'NEXT',
    'APPROVE',
    'NEXT',
    'APPROVE',
  );
  return actor;
}

function runSprintToRetro(actor: ForgeActor): ForgeActor {
  return send(actor, 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT');
}

describe('forge state machine: main flow (supervised)', () => {
  it('starts at INTAKE and goes to DISCOVERY for new projects', () => {
    const a = start({ mode: 'supervised' });
    expect(where(a)).toMatchObject({ state: 'INTAKE', status: 'RUNNING', pendingGate: null });
    send(a, 'NEXT');
    expect(where(a).state).toBe('DISCOVERY');
  });

  it('runs CODEBASE_ANALYSIS first for existing codebases', () => {
    const a = send(start({ mode: 'supervised', existingCodebase: true }), 'NEXT');
    expect(where(a).state).toBe('CODEBASE_ANALYSIS');
    send(a, 'NEXT');
    expect(where(a).state).toBe('DISCOVERY');
  });

  it('visits every pre-sprint state and pauses at G1–G4', () => {
    const a = start({ mode: 'supervised' });
    const steps: [ForgeEvent['type'], string, string | null][] = [
      ['NEXT', 'DISCOVERY', null],
      ['NEXT', 'PRD_REVIEW', 'G1'],
      ['APPROVE', 'STACK_PROPOSAL', null],
      ['NEXT', 'STACK_REVIEW', 'G2'],
      ['APPROVE', 'TOOL_SETUP', null],
      ['NEXT', 'ARCHITECTURE', null],
      ['NEXT', 'ARCH_REVIEW', 'G3'],
      ['APPROVE', 'BACKLOG', null],
      ['NEXT', 'ROADMAP_REVIEW', 'G4'],
      ['APPROVE', 'SPRINT', null],
    ];
    for (const [event, state, gate] of steps) {
      send(a, event);
      expect(where(a)).toMatchObject({ state, pendingGate: gate });
    }
    expect(where(a)).toMatchObject({ sprintPhase: 'PLANNING', sprint: 0 });
  });

  it('ignores NEXT while awaiting approval', () => {
    const a = send(start({ mode: 'supervised' }), 'NEXT', 'NEXT', 'NEXT');
    expect(where(a)).toMatchObject({ state: 'PRD_REVIEW', status: 'AWAITING_APPROVAL' });
  });

  it('walks every sprint phase in order', () => {
    const a = toFirstSprint(start({ mode: 'supervised' }));
    const phases = [
      'CONTRACT_LOCK',
      'BUILD',
      'INTEGRATION',
      'DEV_TEST',
      'PR_REVIEW',
      'QA',
      'DEMO',
      'RETRO',
    ];
    for (const phase of phases) {
      send(a, 'NEXT');
      expect(where(a).sprintPhase).toBe(phase);
    }
    send(a, { type: 'SPRINT_RESULT', green: true });
    expect(where(a)).toMatchObject({ sprintPhase: 'SPRINT_REVIEW', pendingGate: 'G5' });
  });

  it('starts the next sprint after G5, then releases after the last one', () => {
    const a = toFirstSprint(start({ mode: 'supervised' }), 2);
    send(runSprintToRetro(a), { type: 'SPRINT_RESULT', green: true }, 'APPROVE');
    expect(where(a)).toMatchObject({ state: 'SPRINT', sprint: 1, sprintPhase: 'PLANNING' });
    send(runSprintToRetro(a), { type: 'SPRINT_RESULT', green: true }, 'APPROVE');
    expect(where(a)).toMatchObject({ state: 'RELEASE_PREP', pendingGate: null });
    send(a, 'NEXT');
    expect(where(a)).toMatchObject({ state: 'RELEASE', pendingGate: 'G6' });
    send(a, 'APPROVE');
    expect(where(a).state).toBe('MAINTENANCE');
    send(a, 'HOTFIX');
    expect(where(a)).toMatchObject({ state: 'HOTFIX_RELEASE', pendingGate: 'G6' });
    send(a, 'APPROVE');
    expect(where(a).state).toBe('MAINTENANCE');
  });

  it('REPLAN at G5 returns to BACKLOG', () => {
    const a = toFirstSprint(start({ mode: 'supervised' }));
    send(runSprintToRetro(a), { type: 'SPRINT_RESULT', green: true }, 'REPLAN');
    expect(where(a).state).toBe('BACKLOG');
  });
});

describe('forge state machine: sprint loops', () => {
  it('sends changes requested back to BUILD, then blocks after the loop limit', () => {
    const a = toFirstSprint(start({ mode: 'supervised', maxReviewLoops: 3 }));
    send(a, 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT');
    expect(where(a).sprintPhase).toBe('PR_REVIEW');
    send(a, 'REVIEW_CHANGES_REQUESTED');
    expect(where(a).sprintPhase).toBe('BUILD');
    send(a, 'NEXT', 'NEXT', 'NEXT', 'REVIEW_CHANGES_REQUESTED', 'NEXT', 'NEXT', 'NEXT');
    send(a, 'REVIEW_CHANGES_REQUESTED');
    expect(where(a).status).toBe('BLOCKED');
    expect(a.getSnapshot().context.blockedReason).toMatch(/review loop limit/);
  });

  it('QA bugs send the sprint back to BUILD', () => {
    const a = toFirstSprint(start({ mode: 'supervised' }));
    send(a, 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT');
    expect(where(a).sprintPhase).toBe('QA');
    send(a, 'QA_BUGS_FOUND');
    expect(where(a).sprintPhase).toBe('BUILD');
  });
});

describe('forge state machine: modes and gates', () => {
  it('checkpoint pauses at G1 and G3 only before sprints', () => {
    const a = send(start({ mode: 'checkpoint' }), 'NEXT', 'NEXT');
    expect(where(a).pendingGate).toBe('G1');
    send(a, 'APPROVE', 'NEXT');
    expect(where(a).state).toBe('TOOL_SETUP');
    send(a, 'NEXT', 'NEXT');
    expect(where(a).pendingGate).toBe('G3');
    send(a, 'APPROVE', 'NEXT');
    expect(where(a)).toMatchObject({ state: 'SPRINT', sprintPhase: 'PLANNING' });
  });

  it('autopilot runs to the first sprint without pausing', () => {
    const a = send(start({ mode: 'autopilot' }), 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT');
    expect(where(a)).toMatchObject({ state: 'SPRINT', sprintPhase: 'PLANNING' });
  });

  it('autopilot pauses at G5 when the sprint was not green', () => {
    const a = send(start({ mode: 'autopilot' }), { type: 'SET_PLAN', totalSprints: 2 });
    send(a, 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT');
    send(runSprintToRetro(a), { type: 'SPRINT_RESULT', green: false });
    expect(where(a)).toMatchObject({ pendingGate: 'G5', status: 'AWAITING_APPROVAL' });
  });

  it('autopilot continues past green sprints but always stops at G6', () => {
    const a = send(start({ mode: 'autopilot' }), { type: 'SET_PLAN', totalSprints: 1 });
    send(a, 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT', 'NEXT');
    send(runSprintToRetro(a), { type: 'SPRINT_RESULT', green: true }, 'NEXT');
    expect(where(a)).toMatchObject({ state: 'RELEASE', pendingGate: 'G6' });
  });

  it('SET_MODE changes how later gates behave', () => {
    const a = send(
      start({ mode: 'supervised' }),
      'NEXT',
      { type: 'SET_MODE', mode: 'autopilot' },
      'NEXT',
    );
    expect(where(a).state).toBe('STACK_PROPOSAL');
  });
});

describe('forge state machine: cross-cutting states', () => {
  it('BLOCK and UNBLOCK return to the exact state, including sprint phase', () => {
    const a = send(toFirstSprint(start({ mode: 'supervised' })), 'NEXT', 'NEXT');
    send(a, { type: 'BLOCK', reason: 'needs answer' });
    expect(where(a)).toMatchObject({ status: 'BLOCKED', state: 'BLOCKED' });
    send(a, 'UNBLOCK');
    expect(where(a)).toMatchObject({ state: 'SPRINT', sprintPhase: 'BUILD', status: 'RUNNING' });
  });

  it('REQUEST_CHANGES at a gate opens a CR, and CR_DONE returns to the gate', () => {
    const a = send(start({ mode: 'supervised' }), 'NEXT', 'NEXT', 'REQUEST_CHANGES');
    expect(where(a).status).toBe('CHANGE_REQUEST');
    send(a, 'CR_DONE');
    expect(where(a)).toMatchObject({ state: 'PRD_REVIEW', pendingGate: 'G1' });
  });

  it('START_CR works from any main-flow state', () => {
    const a = send(start({ mode: 'supervised' }), 'NEXT', 'START_CR');
    expect(where(a).status).toBe('CHANGE_REQUEST');
    send(a, 'CR_DONE');
    expect(where(a).state).toBe('DISCOVERY');
  });

  it('pauses at 100% of budget and resumes only with budget available', () => {
    const a = send(start({ mode: 'autopilot', budgetUsd: 10 }), 'NEXT');
    send(a, { type: 'USAGE', costUsd: 6 });
    expect(where(a).status).toBe('RUNNING');
    send(a, { type: 'USAGE', costUsd: 4 });
    expect(where(a).status).toBe('BUDGET_PAUSED');
    expect(a.getSnapshot().context.spentUsd).toBe(10);
    send(a, { type: 'SET_BUDGET', budgetUsd: 10 });
    expect(where(a).status).toBe('BUDGET_PAUSED');
    send(a, { type: 'SET_BUDGET', budgetUsd: 20 });
    expect(where(a)).toMatchObject({ status: 'RUNNING', state: 'DISCOVERY' });
  });

  it('counts spend during a change request and pauses once back in the flow', () => {
    const a = send(start({ mode: 'autopilot', budgetUsd: 10 }), 'NEXT', 'START_CR');
    send(a, { type: 'USAGE', costUsd: 12 });
    expect(where(a).status).toBe('CHANGE_REQUEST');
    expect(a.getSnapshot().context.spentUsd).toBe(12);
    send(a, 'CR_DONE', { type: 'USAGE', costUsd: 0.01 });
    expect(where(a).status).toBe('BUDGET_PAUSED');
  });

  it('never pauses for budget when no budget is set', () => {
    const a = send(start({ mode: 'autopilot' }), 'NEXT', { type: 'USAGE', costUsd: 1000 });
    expect(where(a).status).toBe('RUNNING');
  });
});
