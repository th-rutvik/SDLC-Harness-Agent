import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterEach, describe, expect, it } from 'vitest';

import { checkExtract, EXPECTATIONS } from './check-extract.ts';

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function project(requirements: unknown[], gap: string | null): string {
  const dir = mkdtempSync(join(tmpdir(), 'forge-extract-'));
  dirs.push(dir);
  mkdirSync(join(dir, '.forge', 'docs'), { recursive: true });
  writeFileSync(
    join(dir, '.forge/docs/REQUIREMENTS_EXTRACT.json'),
    JSON.stringify({ requirements }),
  );
  if (gap !== null) writeFileSync(join(dir, '.forge/docs/GAP_REPORT.md'), gap);
  return dir;
}

const reqs = (n: number) =>
  Array.from({ length: n }, (_, i) => ({
    id: `FR-${String(i + 1).padStart(3, '0')}`,
    source: { file: 'x.pdf' },
  }));

describe('checkExtract', () => {
  it('has expectations for every example document', () => {
    const examples = fileURLToPath(new URL('../../examples/', import.meta.url));
    const docs = readdirSync(examples).filter(
      (f) => /\.(pdf|docx|xlsx|pptx|png|md)$/.test(f) && f !== 'README.md',
    );
    expect(docs.length).toBeGreaterThanOrEqual(6);
    for (const doc of docs) expect(EXPECTATIONS, doc).toHaveProperty([doc]);
  });

  it('passes a good online-store analysis', () => {
    const dir = project(
      reqs(12),
      'Q1 Which payment provider? C1 USD only vs Germany. G2 Shipping cost undecided.',
    );
    expect(checkExtract(dir, 'online-store-prd.pdf')).toEqual([]);
  });

  it('reports missing planted gaps, too few requirements and bad ids', () => {
    const dir = project([...reqs(3), { id: 'REQ-9' }], 'Nothing to see.');
    const problems = checkExtract(dir, 'online-store-prd.pdf');
    expect(problems).toContain('only 4 requirements, expected at least 10');
    expect(problems).toContain('invalid requirement ids: REQ-9');
    expect(problems).toContain('1 requirement(s) without a source reference');
    expect(problems.filter((p) => p.startsWith('gap report never mentions'))).toHaveLength(3);
  });

  it('reports a missing gap report', () => {
    expect(checkExtract(project(reqs(12), null), 'online-store-prd.pdf')).toContain(
      'GAP_REPORT.md is missing',
    );
  });
});
