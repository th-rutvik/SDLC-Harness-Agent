import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { ForgeConfigSchema } from './config.js';
import { IntakeSchema } from './intake.js';

const template = async (name: string): Promise<unknown> =>
  JSON.parse(
    await readFile(
      fileURLToPath(new URL(`../../../../templates/${name}`, import.meta.url)),
      'utf8',
    ),
  );

describe('schemas match the shipped templates', () => {
  it('intake.example.json is a valid intake', async () => {
    expect(IntakeSchema.safeParse(await template('intake.example.json')).success).toBe(true);
  });

  it('config.default.json is a valid config and equals the schema defaults', async () => {
    const parsed = ForgeConfigSchema.parse(await template('config.default.json'));
    const defaults = ForgeConfigSchema.parse({});
    expect(parsed.thresholds).toEqual(defaults.thresholds);
    expect(parsed.budgets).toEqual(defaults.budgets);
    expect(parsed.maxSchemaRetries).toBe(2);
    expect(parsed.maxReviewLoops).toBe(3);
  });
});

describe('intake rules', () => {
  const base = {
    schemaVersion: 1,
    version: '1.0.0',
    createdAt: '2026-12-03T10:00:00Z',
    summary: 'A todo app',
    inputType: 'idea',
    projectType: 'new',
    mode: 'supervised',
    constraints: {},
    integrations: {},
  };

  it('fills defaults for an idea intake', () => {
    const intake = IntakeSchema.parse(base);
    expect(intake.constraints.sprintCapacity).toBe(20);
    expect(intake.integrations.tracker).toBe('none');
  });

  it('requires documents for document intake and a repo for existing projects', () => {
    const doc = IntakeSchema.safeParse({ ...base, inputType: 'document' });
    expect(doc.success).toBe(false);
    const existing = IntakeSchema.safeParse({ ...base, projectType: 'existing' });
    expect(existing.success).toBe(false);
  });
});
