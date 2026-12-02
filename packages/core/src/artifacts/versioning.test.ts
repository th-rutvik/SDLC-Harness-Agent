import { describe, expect, it } from 'vitest';

import type { ArtifactFrontMatter } from '../schemas/artifact.js';
import { parseArtifact, renderArtifact, splitFrontMatter } from './front-matter.js';
import { applyBump, bumpVersion, classifyChange, isChangelogMonotonic } from './versioning.js';

const meta = (over: Partial<ArtifactFrontMatter> = {}): ArtifactFrontMatter => ({
  artifact: 'API_CONTRACT',
  version: '1.1.0',
  status: 'draft',
  updated: '2026-12-01',
  changelog: [
    { version: '1.0.0', date: '2026-11-30', summary: 'Initial', cr: null },
    { version: '1.1.0', date: '2026-12-01', summary: 'Add orders', cr: null },
  ],
  ...over,
});

describe('versioning', () => {
  it.each([
    ['1.1.0', 'major', '2.0.0'],
    ['1.1.0', 'minor', '1.2.0'],
    ['1.1.0', 'patch', '1.1.1'],
  ] as const)('bumps %s by %s to %s', (from, kind, to) => {
    expect(bumpVersion(from, kind)).toBe(to);
  });

  it('rejects invalid versions', () => {
    expect(() => bumpVersion('v1', 'patch')).toThrow(/invalid version/);
  });

  it.each([
    ['1.0.0', '2.0.0', 'major'],
    ['1.0.0', '1.1.0', 'minor'],
    ['1.0.0', '1.0.1', 'patch'],
    ['1.1.0', '1.0.0', null],
    ['1.0.0', '1.0.0', null],
  ] as const)('classifies %s → %s as %s', (from, to, kind) => {
    expect(classifyChange(from, to)).toBe(kind);
  });

  it('applyBump adds a changelog entry and resets status to draft', () => {
    const next = applyBump(meta({ status: 'approved' }), {
      kind: 'major',
      summary: 'Rename price to unitPrice',
      cr: 'CR-003',
      date: '2026-12-03',
    });
    expect(next).toMatchObject({ version: '2.0.0', status: 'draft', updated: '2026-12-03' });
    expect(next.changelog.at(-1)).toEqual({
      version: '2.0.0',
      date: '2026-12-03',
      summary: 'Rename price to unitPrice',
      cr: 'CR-003',
    });
    expect(isChangelogMonotonic(next.changelog)).toBe(true);
  });

  it('refuses to change superseded artifacts', () => {
    expect(() =>
      applyBump(meta({ status: 'superseded' }), {
        kind: 'patch',
        summary: 'x',
        cr: 'CR-001',
        date: 'd',
      }),
    ).toThrow(/superseded/);
  });

  it('detects a non-monotonic changelog', () => {
    expect(
      isChangelogMonotonic([
        ...meta().changelog,
        { version: '1.0.5', date: 'd', summary: 's', cr: null },
      ]),
    ).toBe(false);
  });
});

describe('front matter', () => {
  it('round-trips render and parse', () => {
    const text = renderArtifact(meta(), '# Contract\n');
    const { meta: parsed, body } = parseArtifact(text);
    expect(parsed).toMatchObject({ artifact: 'API_CONTRACT', version: '1.1.0' });
    expect(body).toBe('# Contract\n');
  });

  it('reports which front matter fields are wrong', () => {
    const bad = renderArtifact({ artifact: 'PRD', version: '1.0', status: 'final' }, 'x');
    expect(() => parseArtifact(bad)).toThrow(/version.*status|status.*version/s);
  });

  it('requires the last changelog entry to match the version', () => {
    expect(() => parseArtifact(renderArtifact(meta({ version: '1.2.0' }), 'x'))).toThrow(
      /last changelog entry/,
    );
  });

  it('treats a document without front matter as body only', () => {
    expect(splitFrontMatter('# Just text')).toEqual({ frontMatter: {}, body: '# Just text' });
  });
});
