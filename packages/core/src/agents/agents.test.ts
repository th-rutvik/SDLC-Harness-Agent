import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { loadAgents, parseAgent, withModelOverrides } from './agent-loader.js';
import {
  extractLastJsonBlock,
  runWithValidation,
  validateAgentReply,
} from './result-validation.js';

const agentsDir = fileURLToPath(new URL('../../../../agents', import.meta.url));

const reply = (result: unknown) =>
  `Done.\n\n\`\`\`json\n${JSON.stringify(result, null, 2)}\n\`\`\``;

const good = {
  agent: 'product-manager',
  status: 'done',
  summary: 'Wrote PRD 1.0.0.',
  artifacts: [{ path: '.forge/docs/PRD.md', artifact: 'PRD', version: '1.0.0', change: 'created' }],
  questions: [],
  assumptions: [],
  data: { prdVersion: '1.0.0' },
};

describe('agent loader', () => {
  it('loads the 16 plugin agents from agents/ (single source of truth)', async () => {
    const agents = await loadAgents(agentsDir);
    expect(agents.size).toBe(16);
    const reviewer = agents.get('code-reviewer');
    expect(reviewer).toMatchObject({ model: 'opus', isolation: null });
    expect(reviewer?.disallowedTools).toEqual(expect.arrayContaining(['Agent', 'Edit', 'Write']));
    expect(reviewer?.prompt).toMatch(/^You are the \*\*code-reviewer\*\*/);
    expect(agents.get('backend-developer')?.isolation).toBe('worktree');
  });

  it('rejects an agent that has the Agent tool or bad front matter', () => {
    expect(() =>
      parseAgent('---\nname: x\ndescription: d\ntools: Read, Agent\n---\nbody', 'x.md'),
    ).toThrow(/Agent tool/);
    expect(() => parseAgent('---\nname: Bad Name\n---\n', 'b.md')).toThrow(/b\.md/);
  });

  it('applies model overrides from config without mutating the originals', async () => {
    const agents = await loadAgents(agentsDir);
    const overridden = withModelOverrides(agents, { 'tech-writer': 'haiku' });
    expect(overridden.get('tech-writer')?.model).toBe('haiku');
    expect(agents.get('tech-writer')?.model).toBe('sonnet');
  });
});

describe('agent result validation', () => {
  it('accepts a valid result and picks the last json block', () => {
    const text = `\`\`\`json\n{"draft": true}\n\`\`\`\n${reply(good)}`;
    expect(extractLastJsonBlock(text)).toContain('"product-manager"');
    expect(validateAgentReply('product-manager', text)).toMatchObject({ ok: true });
  });

  it.each([
    ['no block', 'I finished.', /no ```json result block/],
    ['invalid JSON', '```json\n{ nope }\n```', /not valid JSON/],
    ['wrong agent', reply({ ...good, agent: 'qa-engineer' }), /expected "product-manager"/],
    ['bad status', reply({ ...good, status: 'finished' }), /status/],
    ['blocked without questions', reply({ ...good, status: 'blocked' }), /blocking question/],
  ])('rejects %s', (_name, text, error) => {
    const outcome = validateAgentReply('product-manager', text);
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors.join('\n')).toMatch(error);
  });

  it('checks role-specific data, e.g. the reviewer verdict', () => {
    const review = {
      ...good,
      agent: 'code-reviewer',
      data: { verdict: 'lgtm', findings: [], checks: {} },
    };
    const outcome = validateAgentReply('code-reviewer', reply(review));
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.errors[0]).toMatch(/^data\.verdict/);
  });
});

describe('retry and escalation (§2.4)', () => {
  it('retries with the errors as feedback and succeeds', async () => {
    const feedbacks: (string | null)[] = [];
    const outcome = await runWithValidation('product-manager', (attempt, feedback) => {
      feedbacks.push(feedback);
      return Promise.resolve(attempt < 3 ? 'oops' : reply(good));
    });
    expect(outcome).toMatchObject({ status: 'ok', attempts: 3 });
    expect(feedbacks[0]).toBeNull();
    expect(feedbacks[1]).toMatch(/did not match the contract[\s\S]*no ```json/);
  });

  it('escalates after 2 retries (3 attempts in total)', async () => {
    let calls = 0;
    const outcome = await runWithValidation('product-manager', () => {
      calls++;
      return Promise.resolve('still no json');
    });
    expect(calls).toBe(3);
    expect(outcome).toEqual({
      status: 'escalate',
      attempts: 3,
      errors: ['no ```json result block found at the end of the reply'],
    });
  });

  it('respects a custom retry limit', async () => {
    const outcome = await runWithValidation('product-manager', () => Promise.resolve('x'), 0);
    expect(outcome.attempts).toBe(1);
  });
});
