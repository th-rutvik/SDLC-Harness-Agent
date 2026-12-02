/**
 * Checks the document-analyst's output for one example (build-plan Phase 4 "done when").
 * Usage: node scripts/live/check-extract.ts <project-dir> <example-file-name>
 */
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export interface ExtractExpectation {
  minRequirements: number;
  /** Each group must have at least one match in GAP_REPORT.md (case-insensitive). */
  gapMentions: readonly (readonly string[])[];
}

/** What a correct analysis of each example must find. The gaps are planted in the sources. */
export const EXPECTATIONS: Readonly<Record<string, ExtractExpectation>> = {
  'online-store-prd.pdf': {
    minRequirements: 10,
    gapMentions: [
      ['payment provider', 'payment'],
      ['currency', 'euro', 'eur', 'germany'],
      ['shipping'],
    ],
  },
  'admin-dashboard-brief.docx': {
    minRequirements: 8,
    gapMentions: [
      ['driver', 'drivers'],
      ['retention', 'history', 'how long'],
    ],
  },
  'event-booking-requirements.xlsx': { minRequirements: 4, gapMentions: [['email', 'provider']] },
  'event-booking-kickoff.pptx': {
    minRequirements: 3,
    gapMentions: [['payment', 'card provider', 'refund']],
  },
  'team-wiki-brief.md': {
    minRequirements: 6,
    gapMentions: [['comment', 'template', 'retention', 'search']],
  },
  'whiteboard-note.png': { minRequirements: 2, gapMentions: [['refund', 'seats']] },
};

interface Requirement {
  id?: unknown;
  statement?: unknown;
  source?: { file?: unknown };
}

function readJson(path: string): unknown {
  try {
    return JSON.parse(readFileSync(path, 'utf8')) as unknown;
  } catch {
    return undefined;
  }
}

function requirementProblems(requirements: readonly Requirement[], min: number): string[] {
  const problems: string[] = [];
  if (requirements.length < min)
    problems.push(`only ${requirements.length} requirements, expected at least ${min}`);
  const ids = requirements.map((r) => String(r.id));
  const badIds = ids.filter((id) => !/^(FR|NFR|CON)-\d{3}$/.test(id));
  if (badIds.length > 0) problems.push(`invalid requirement ids: ${badIds.slice(0, 5).join(', ')}`);
  if (new Set(ids).size !== ids.length) problems.push('duplicate requirement ids');
  const unsourced = requirements.filter((r) => typeof r.source?.file !== 'string').length;
  if (unsourced > 0) problems.push(`${unsourced} requirement(s) without a source reference`);
  return problems;
}

export function checkExtract(dir: string, example: string): string[] {
  const expected = EXPECTATIONS[example];
  if (!expected) return [`no expectations defined for ${example}`];
  const docs = join(dir, '.forge', 'docs');

  const extract = readJson(join(docs, 'REQUIREMENTS_EXTRACT.json')) as
    { requirements?: Requirement[] } | undefined;
  const problems = Array.isArray(extract?.requirements)
    ? requirementProblems(extract.requirements, expected.minRequirements)
    : ['REQUIREMENTS_EXTRACT.json is missing or has no requirements array'];

  const gapPath = join(docs, 'GAP_REPORT.md');
  if (!existsSync(gapPath)) return [...problems, 'GAP_REPORT.md is missing'];
  const gap = readFileSync(gapPath, 'utf8').toLowerCase();
  for (const group of expected.gapMentions) {
    if (!group.some((word) => gap.includes(word)))
      problems.push(`gap report never mentions any of: ${group.join(' / ')}`);
  }
  return problems;
}

const isMain =
  process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const [dir, example] = process.argv.slice(2);
  if (!dir || !example) {
    console.error('usage: check-extract.ts <project-dir> <example-file-name>');
    process.exit(2);
  }
  const problems = checkExtract(dir, example);
  if (problems.length > 0) {
    console.error(`FAIL ${example} (${problems.length}):\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log(`PASS ${example}: extract and gap report look right`);
}
