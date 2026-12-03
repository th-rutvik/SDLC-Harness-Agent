import { assign, setup } from 'xstate';

import type { DeliveryMode } from '../schemas/common.js';
import { canAutoPass, type GateId } from './gates.js';

export interface ForgeContext {
  mode: DeliveryMode;
  existingCodebase: boolean;
  sprint: number | null;
  totalSprints: number;
  reviewLoops: number;
  maxReviewLoops: number;
  lastSprintGreen: boolean;
  spentUsd: number;
  budgetUsd: number | null;
  blockedReason: string | null;
}

export interface ForgeInput {
  mode: DeliveryMode;
  existingCodebase?: boolean;
  budgetUsd?: number | null;
  maxReviewLoops?: number;
}

export type ForgeMachineEvent =
  | { type: 'NEXT' }
  | { type: 'APPROVE' }
  | { type: 'REQUEST_CHANGES' }
  | { type: 'REPLAN' }
  | { type: 'SET_PLAN'; totalSprints: number }
  | { type: 'REVIEW_CHANGES_REQUESTED' }
  | { type: 'QA_BUGS_FOUND' }
  | { type: 'SPRINT_RESULT'; green: boolean }
  | { type: 'BLOCK'; reason: string }
  | { type: 'UNBLOCK' }
  | { type: 'START_CR' }
  | { type: 'CR_DONE' }
  | { type: 'USAGE'; costUsd: number }
  | { type: 'SET_BUDGET'; budgetUsd: number | null }
  | { type: 'SET_MODE'; mode: DeliveryMode }
  | { type: 'HOTFIX' };

/** A gate state: decide on entry, then either auto-pass or wait for a person. */
function gateState(gate: GateId, next: string, extra: Record<string, unknown> = {}) {
  return {
    initial: 'deciding',
    states: {
      deciding: {
        always: [
          { guard: { type: 'canAutoPass', params: { gate } }, target: next },
          { target: 'awaiting' },
        ],
      },
      awaiting: {
        on: { APPROVE: next, REQUEST_CHANGES: '#forge.CHANGE_REQUEST', ...extra },
      },
    },
  } as const;
}

const linear = (target: string) => ({ on: { NEXT: target } }) as const;

export const forgeMachine = setup({
  types: {
    context: {} as ForgeContext,
    events: {} as ForgeMachineEvent,
    input: {} as ForgeInput,
  },
  guards: {
    canAutoPass: ({ context }, params: { gate: GateId }) => canAutoPass(params.gate, context),
    isExistingCodebase: ({ context }) => context.existingCodebase,
    hasMoreSprints: ({ context }) => (context.sprint ?? 0) + 1 < context.totalSprints,
    reviewLoopsExhausted: ({ context }) => context.reviewLoops + 1 >= context.maxReviewLoops,
    wouldExceedBudget: ({ context, event }) =>
      event.type === 'USAGE' &&
      context.budgetUsd !== null &&
      context.spentUsd + event.costUsd >= context.budgetUsd,
    budgetAvailable: ({ context, event }) => {
      const budget = event.type === 'SET_BUDGET' ? event.budgetUsd : context.budgetUsd;
      return budget === null || context.spentUsd < budget;
    },
  },
  actions: {
    startFirstSprint: assign({ sprint: 0, reviewLoops: 0, lastSprintGreen: false }),
    startNextSprint: assign({
      sprint: ({ context }) => (context.sprint ?? 0) + 1,
      reviewLoops: 0,
      lastSprintGreen: false,
    }),
    countReviewLoop: assign({ reviewLoops: ({ context }) => context.reviewLoops + 1 }),
    addSpend: assign({
      spentUsd: ({ context, event }) =>
        context.spentUsd + (event.type === 'USAGE' ? event.costUsd : 0),
    }),
  },
}).createMachine({
  id: 'forge',
  context: ({ input }) => ({
    mode: input.mode,
    existingCodebase: input.existingCodebase ?? false,
    sprint: null,
    totalSprints: 1,
    reviewLoops: 0,
    maxReviewLoops: input.maxReviewLoops ?? 3,
    lastSprintGreen: false,
    spentUsd: 0,
    budgetUsd: input.budgetUsd ?? null,
    blockedReason: null,
  }),
  initial: 'flow',
  on: {
    // Spend is always counted. Outside the main flow (CR, blocked) it never pauses;
    // the next USAGE back in the flow pauses if the budget is gone.
    USAGE: { actions: 'addSpend' },
    SET_MODE: { actions: assign({ mode: ({ event }) => event.mode }) },
    SET_PLAN: { actions: assign({ totalSprints: ({ event }) => Math.max(1, event.totalSprints) }) },
  },
  states: {
    flow: {
      initial: 'INTAKE',
      on: {
        BLOCK: {
          target: 'BLOCKED',
          actions: assign({ blockedReason: ({ event }) => event.reason }),
        },
        START_CR: 'CHANGE_REQUEST',
        USAGE: [
          { guard: 'wouldExceedBudget', target: 'BUDGET_PAUSED', actions: 'addSpend' },
          { actions: 'addSpend' },
        ],
      },
      states: {
        INTAKE: {
          on: {
            NEXT: [
              { guard: 'isExistingCodebase', target: 'CODEBASE_ANALYSIS' },
              { target: 'DISCOVERY' },
            ],
          },
        },
        CODEBASE_ANALYSIS: linear('DISCOVERY'),
        DISCOVERY: linear('PRD_REVIEW'),
        PRD_REVIEW: gateState('G1', '#forge.flow.STACK_PROPOSAL'),
        STACK_PROPOSAL: linear('STACK_REVIEW'),
        STACK_REVIEW: gateState('G2', '#forge.flow.TOOL_SETUP'),
        TOOL_SETUP: linear('ARCHITECTURE'),
        ARCHITECTURE: linear('ARCH_REVIEW'),
        ARCH_REVIEW: gateState('G3', '#forge.flow.BACKLOG'),
        BACKLOG: linear('ROADMAP_REVIEW'),
        ROADMAP_REVIEW: gateState('G4', '#forge.flow.SPRINT_START'),
        SPRINT_START: { always: { target: 'SPRINT', actions: 'startFirstSprint' } },
        SPRINT: {
          initial: 'PLANNING',
          states: {
            PLANNING: linear('CONTRACT_LOCK'),
            CONTRACT_LOCK: linear('BUILD'),
            BUILD: linear('INTEGRATION'),
            INTEGRATION: linear('DEV_TEST'),
            DEV_TEST: linear('PR_REVIEW'),
            PR_REVIEW: {
              on: {
                NEXT: 'QA',
                REVIEW_CHANGES_REQUESTED: [
                  {
                    guard: 'reviewLoopsExhausted',
                    target: '#forge.BLOCKED',
                    actions: assign({
                      blockedReason: 'review loop limit reached; escalate to the user',
                    }),
                  },
                  { target: 'BUILD', actions: 'countReviewLoop' },
                ],
              },
            },
            QA: { on: { NEXT: 'DEMO', QA_BUGS_FOUND: 'BUILD' } },
            DEMO: linear('RETRO'),
            RETRO: {
              on: {
                SPRINT_RESULT: {
                  target: 'SPRINT_REVIEW',
                  actions: assign({ lastSprintGreen: ({ event }) => event.green }),
                },
              },
            },
            SPRINT_REVIEW: gateState('G5', '#forge.flow.SPRINT_DONE', {
              REPLAN: '#forge.flow.BACKLOG',
            }),
          },
        },
        SPRINT_DONE: {
          always: [
            {
              guard: 'hasMoreSprints',
              target: 'SPRINT',
              reenter: true,
              actions: 'startNextSprint',
            },
            { target: 'RELEASE_PREP' },
          ],
        },
        RELEASE_PREP: linear('RELEASE'),
        RELEASE: gateState('G6', '#forge.flow.MAINTENANCE'),
        MAINTENANCE: { on: { HOTFIX: 'HOTFIX_RELEASE' } },
        // A hotfix is built and checked outside the loop, then waits here for a person (G6).
        HOTFIX_RELEASE: gateState('G6', '#forge.flow.MAINTENANCE'),
        hist: { type: 'history', history: 'deep' },
      },
    },
    BLOCKED: {
      on: { UNBLOCK: { target: 'flow.hist', actions: assign({ blockedReason: null }) } },
    },
    BUDGET_PAUSED: {
      on: {
        SET_BUDGET: [
          {
            guard: 'budgetAvailable',
            target: 'flow.hist',
            actions: assign({ budgetUsd: ({ event }) => event.budgetUsd }),
          },
          { actions: assign({ budgetUsd: ({ event }) => event.budgetUsd }) },
        ],
      },
    },
    CHANGE_REQUEST: {
      on: { CR_DONE: 'flow.hist' },
    },
  },
});

export type ForgeMachine = typeof forgeMachine;
