import { describe, expect, it } from 'vitest';

import { buildPrompt } from './delegate.js';
import { buildIntake } from './intake.js';

describe('buildIntake', () => {
  const now = new Date('2026-12-03T10:00:00Z');

  it('builds a document intake with relative paths and detected kinds', () => {
    const { intake, assumptions } = buildIntake({
      root: '/work/shop',
      docs: ['/work/shop/docs/brief.pdf', 'notes.xlsx'],
      mode: 'checkpoint',
      aiBudgetUsd: 20,
      now,
    });
    expect(intake).toMatchObject({
      inputType: 'document',
      documents: [
        { path: 'docs/brief.pdf', kind: 'pdf' },
        { path: 'notes.xlsx', kind: 'xlsx' },
      ],
      mode: 'checkpoint',
      projectType: 'new',
      createdAt: '2026-12-03T10:00:00.000Z',
    });
    expect(intake.constraints.aiBudgetUsd).toBe(20);
    expect(assumptions).toEqual([]);
  });

  it('records defaults as assumptions for an idea', () => {
    const { intake, assumptions } = buildIntake({ root: '/w', idea: 'A habit tracker', now });
    expect(intake).toMatchObject({
      inputType: 'idea',
      idea: 'A habit tracker',
      mode: 'supervised',
      answeredBy: 'assumption',
    });
    expect(assumptions).toEqual([
      'delivery mode not given → supervised',
      'AI budget not given → $50 per run',
    ]);
  });

  it('marks existing codebases', () => {
    expect(
      buildIntake({ root: '/w', idea: 'x', existingRepo: '../legacy', now }).intake,
    ).toMatchObject({
      projectType: 'existing',
      existingRepo: '../legacy',
    });
  });

  it('needs a document or an idea', () => {
    expect(() => buildIntake({ root: '/w', now })).toThrow(/--doc or an --idea/);
  });
});

describe('buildPrompt', () => {
  it('follows the forge-workflow delegation format', () => {
    const prompt = buildPrompt(
      {
        agent: 'product-manager',
        mode: 'prd',
        task: 'Write the PRD.',
        inputs: ['a.md'],
        outputs: ['PRD.md'],
        template: 't.md',
        context: { mode: 'autopilot' },
      },
      { Q1: 'Families' },
      ['Q2: assumed card only'],
    );
    expect(prompt).toContain('**Task (mode: prd):** Write the PRD.');
    expect(prompt).toContain('- a.md');
    expect(prompt).toContain('**Template:** t.md');
    expect(prompt).toContain('"mode": "autopilot"');
    expect(prompt).toContain('- Q1: Families');
    expect(prompt).toContain('- Q2: assumed card only');
    expect(prompt.trimEnd().endsWith('forge:agent-result-contract skill.')).toBe(true);
  });
});
