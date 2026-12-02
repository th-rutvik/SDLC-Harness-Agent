import { describe, expect, it } from 'vitest';

import { agentName, checkWrite } from './guard-paths.ts';

const root = '/work/app';

describe('guard-paths: per-agent write allow-lists', () => {
  it('lets the main session (no agent) write anywhere', () => {
    expect(checkWrite(undefined, `${root}/src/index.ts`, root).allowed).toBe(true);
  });

  it('accepts namespaced plugin agent names', () => {
    expect(agentName('forge:qa-engineer')).toBe('qa-engineer');
    expect(agentName('qa-engineer')).toBe('qa-engineer');
  });

  it('lets QA write tests and sprint reports but not application code', () => {
    expect(checkWrite('forge:qa-engineer', `${root}/e2e/checkout.spec.ts`, root).allowed).toBe(
      true,
    );
    expect(
      checkWrite('forge:qa-engineer', `${root}/.forge/sprints/sprint-1/qa-report.md`, root).allowed,
    ).toBe(true);
    const blocked = checkWrite('forge:qa-engineer', `${root}/apps/api/src/orders.ts`, root);
    expect(blocked).toMatchObject({ allowed: false });
    expect(blocked.reason).toMatch(/may only write to: e2e\//);
  });

  it('blocks every write by read-only reviewers', () => {
    expect(checkWrite('forge:code-reviewer', `${root}/.forge/notes.md`, root)).toMatchObject({
      allowed: false,
    });
    expect(checkWrite('forge:security-reviewer', `${root}/README.md`, root)).toMatchObject({
      allowed: false,
    });
  });

  it('lets developers write anywhere in their worktree', () => {
    expect(
      checkWrite('forge:backend-developer', `${root}/apps/api/src/orders.ts`, root).allowed,
    ).toBe(true);
  });

  it('rejects path traversal for restricted agents', () => {
    expect(checkWrite('forge:tech-writer', 'docs/../apps/api/src/x.ts', root)).toMatchObject({
      allowed: false,
    });
  });
});
