import type { ForgeConfig } from '../schemas/config.js';

/** Measured results for one sprint or PR. Missing values mean "not run". */
export interface QualityMeasurements {
  lintErrors?: number;
  typeErrors?: number;
  maxCognitiveComplexity?: number;
  maxCyclomaticComplexity?: number;
  duplicationPct?: number;
  architectureViolations?: number;
  testsFailed?: number;
  coverageChangedFilesPct?: number;
  mutationScorePct?: number;
  contractFailures?: number;
  unapprovedBreakingChanges?: number;
  e2eFailed?: number;
  a11ySeriousOrCritical?: number;
  lighthousePerformance?: number;
  securityHighOrCritical?: number;
  secrets?: number;
  openP0P1Bugs?: number;
  reviewBlockersOrMajors?: number;
}

export type GateStatus = 'pass' | 'fail' | 'not_run';

export interface GateCheck {
  id: string;
  label: string;
  status: GateStatus;
  actual: number | null;
  threshold: string;
  /** Required checks must pass for the sprint to be green; optional ones only report. */
  required: boolean;
}

type Thresholds = ForgeConfig['thresholds'];

interface Rule {
  id: keyof QualityMeasurements;
  label: string;
  limit: (t: Thresholds) => number;
  /** "max": actual must be ≤ limit. "min": actual must be ≥ limit. */
  kind: 'max' | 'min';
  required: boolean;
}

/** PROJECT_BRIEF.md §16, with thresholds from `.forge/config.json`. */
const RULES: readonly Rule[] = [
  { id: 'lintErrors', label: 'Lint', limit: () => 0, kind: 'max', required: true },
  { id: 'typeErrors', label: 'Typecheck', limit: () => 0, kind: 'max', required: true },
  {
    id: 'maxCognitiveComplexity',
    label: 'Cognitive complexity',
    limit: (t) => t.cognitiveComplexity,
    kind: 'max',
    required: true,
  },
  {
    id: 'maxCyclomaticComplexity',
    label: 'Cyclomatic complexity',
    limit: (t) => t.cyclomaticComplexity,
    kind: 'max',
    required: true,
  },
  {
    id: 'duplicationPct',
    label: 'Duplicate code %',
    limit: (t) => t.duplicationPct,
    kind: 'max',
    required: true,
  },
  {
    id: 'architectureViolations',
    label: 'Architecture boundaries',
    limit: (t) => t.architectureViolations,
    kind: 'max',
    required: true,
  },
  {
    id: 'testsFailed',
    label: 'Unit + integration tests',
    limit: () => 0,
    kind: 'max',
    required: true,
  },
  {
    id: 'coverageChangedFilesPct',
    label: 'Coverage on changed files %',
    limit: (t) => t.coverageChangedFilesPct,
    kind: 'min',
    required: true,
  },
  {
    id: 'mutationScorePct',
    label: 'Mutation score % (core logic)',
    limit: (t) => t.mutationScorePct,
    kind: 'min',
    required: false,
  },
  {
    id: 'contractFailures',
    label: 'API matches contract',
    limit: () => 0,
    kind: 'max',
    required: true,
  },
  {
    id: 'unapprovedBreakingChanges',
    label: 'Unapproved breaking API changes',
    limit: () => 0,
    kind: 'max',
    required: true,
  },
  { id: 'e2eFailed', label: 'E2E smoke', limit: () => 0, kind: 'max', required: true },
  {
    id: 'a11ySeriousOrCritical',
    label: 'Accessibility (serious/critical)',
    limit: (t) => t.a11ySeriousOrCritical,
    kind: 'max',
    required: true,
  },
  {
    id: 'lighthousePerformance',
    label: 'Lighthouse performance',
    limit: (t) => t.lighthousePerformance,
    kind: 'min',
    required: false,
  },
  {
    id: 'securityHighOrCritical',
    label: 'Security (high/critical)',
    limit: (t) => t.securityHighOrCritical,
    kind: 'max',
    required: true,
  },
  { id: 'secrets', label: 'Secrets', limit: (t) => t.secrets, kind: 'max', required: true },
  {
    id: 'openP0P1Bugs',
    label: 'Open P0/P1 bugs',
    limit: (t) => t.openP0P1Bugs,
    kind: 'max',
    required: true,
  },
  {
    id: 'reviewBlockersOrMajors',
    label: 'Review blocker/major findings',
    limit: () => 0,
    kind: 'max',
    required: true,
  },
];

function evaluate(rule: Rule, actual: number | undefined, thresholds: Thresholds): GateCheck {
  const limit = rule.limit(thresholds);
  const threshold = rule.kind === 'max' ? `≤ ${String(limit)}` : `≥ ${String(limit)}`;
  if (actual === undefined) {
    return {
      id: rule.id,
      label: rule.label,
      status: 'not_run',
      actual: null,
      threshold,
      required: rule.required,
    };
  }
  const ok = rule.kind === 'max' ? actual <= limit : actual >= limit;
  return {
    id: rule.id,
    label: rule.label,
    status: ok ? 'pass' : 'fail',
    actual,
    threshold,
    required: rule.required,
  };
}

export interface QualityReport {
  checks: GateCheck[];
  /** True when no required check failed and none was skipped (autopilot G5 needs this). */
  green: boolean;
  failed: string[];
  notRun: string[];
}

/** Evaluates measurements against the §16 gates. A required check that did not run is not green. */
export function evaluateQualityGates(
  measured: QualityMeasurements,
  thresholds: Thresholds,
): QualityReport {
  const checks = RULES.map((rule) => evaluate(rule, measured[rule.id], thresholds));
  const failed = checks.filter((c) => c.status === 'fail').map((c) => c.id);
  const notRun = checks.filter((c) => c.status === 'not_run' && c.required).map((c) => c.id);
  const requiredFailed = checks.some((c) => c.required && c.status === 'fail');
  return { checks, green: !requiredFailed && notRun.length === 0, failed, notRun };
}

/** Markdown table for QA reports, PR reviews and gate summaries. */
const ICONS: Readonly<Record<GateStatus, string>> = {
  pass: '✅ pass',
  fail: '❌ fail',
  not_run: '— not run',
};

function tableRow(c: GateCheck): string {
  const actual = c.actual === null ? '—' : String(c.actual);
  const result = ICONS[c.status] + (c.required ? '' : ' (optional)');
  return `| ${c.label} | ${actual} | ${c.threshold} | ${result} |`;
}

export function qualityTable(report: QualityReport): string {
  return [
    '| Check | Actual | Threshold | Result |',
    '|---|---|---|---|',
    ...report.checks.map(tableRow),
  ].join('\n');
}
