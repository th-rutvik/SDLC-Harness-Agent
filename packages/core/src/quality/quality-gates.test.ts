import { describe, expect, it } from 'vitest';

import { ForgeConfigSchema } from '../schemas/config.js';
import { evaluateQualityGates, qualityTable, type QualityMeasurements } from './quality-gates.js';

const thresholds = ForgeConfigSchema.parse({}).thresholds;

const allGreen: QualityMeasurements = {
  lintErrors: 0,
  typeErrors: 0,
  maxCognitiveComplexity: 12,
  maxCyclomaticComplexity: 8,
  duplicationPct: 1.5,
  architectureViolations: 0,
  testsFailed: 0,
  coverageChangedFilesPct: 86,
  contractFailures: 0,
  unapprovedBreakingChanges: 0,
  e2eFailed: 0,
  a11ySeriousOrCritical: 0,
  securityHighOrCritical: 0,
  secrets: 0,
  openP0P1Bugs: 0,
  reviewBlockersOrMajors: 0,
};

describe('quality gates (§16)', () => {
  it('is green when every required check passes; optional checks may be skipped', () => {
    const report = evaluateQualityGates(allGreen, thresholds);
    expect(report).toMatchObject({ green: true, failed: [], notRun: [] });
    expect(report.checks.find((c) => c.id === 'lighthousePerformance')).toMatchObject({
      status: 'not_run',
      required: false,
    });
  });

  it.each([
    ['maxCognitiveComplexity', 16],
    ['duplicationPct', 3.1],
    ['coverageChangedFilesPct', 79],
    ['a11ySeriousOrCritical', 1],
    ['secrets', 1],
    ['openP0P1Bugs', 2],
  ] as const)('fails when %s is %d', (id, value) => {
    const report = evaluateQualityGates({ ...allGreen, [id]: value }, thresholds);
    expect(report.green).toBe(false);
    expect(report.failed).toEqual([id]);
  });

  it('a skipped required check is not green (autopilot must not continue on missing evidence)', () => {
    const rest: QualityMeasurements = { ...allGreen };
    delete rest.e2eFailed;
    const report = evaluateQualityGates(rest, thresholds);
    expect(report).toMatchObject({ green: false, failed: [], notRun: ['e2eFailed'] });
  });

  it('a failing optional check is reported but does not block', () => {
    const report = evaluateQualityGates(
      { ...allGreen, lighthousePerformance: 70, mutationScorePct: 40 },
      thresholds,
    );
    expect(report.green).toBe(true);
    expect(report.failed).toEqual(['mutationScorePct', 'lighthousePerformance']);
  });

  it('uses thresholds from config', () => {
    const strict = { ...thresholds, coverageChangedFilesPct: 90 };
    expect(evaluateQualityGates(allGreen, strict).failed).toEqual(['coverageChangedFilesPct']);
  });

  it('renders a Markdown table', () => {
    const table = qualityTable(evaluateQualityGates({ ...allGreen, secrets: 1 }, thresholds));
    expect(table).toContain('| Secrets | 1 | ≤ 0 | ❌ fail |');
    expect(table).toContain('| Lighthouse performance | — | ≥ 85 | — not run (optional) |');
  });
});
