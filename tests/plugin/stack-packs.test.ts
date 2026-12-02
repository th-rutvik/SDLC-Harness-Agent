import { accessSync, constants, existsSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it } from 'vitest';

import { readMarkdown, readYaml, repoPath, stringList } from './lib.js';

/** v1 packs required by build-plan Phase 2 (nextjs and nestjs arrive in Phase 9). */
const PHASE_2_PACKS = ['react-vite', 'express'];

describe.each(PHASE_2_PACKS)('stack pack %s', (pack) => {
  const dir = repoPath('stack-packs', pack);
  const manifest = readYaml(join(dir, 'pack.yaml'));
  const scaffold = manifest.scaffold as Record<string, unknown> | undefined;

  it('has a manifest that names itself, its versions and its tools', () => {
    expect(manifest.name).toBe(pack);
    expect(manifest.language).toBe('typescript');
    expect(manifest.versions).toHaveProperty('node');
    expect(Array.isArray(manifest.requiredTools)).toBe(true);
  });

  it('pins TypeScript to 6.0 so typescript-eslint gates work (D-009)', () => {
    expect((manifest.versions as Record<string, string>).typescript).toBe('~6.0.3');
  });

  it('has every §10 part', () => {
    for (const part of [
      'review-rules.md',
      'CODING_STANDARDS.partial.md',
      'scaffold',
      'config',
      'skills',
    ]) {
      expect(existsSync(join(dir, part)), `${pack}/${part}`).toBe(true);
    }
  });

  it('references only files that exist', () => {
    const paths = [
      String(scaffold?.script),
      String(scaffold?.template),
      String(manifest.reviewRules),
      String(manifest.codingStandards),
      ...stringList(manifest.config),
      ...stringList(manifest.skills).map((s) => join(s, 'SKILL.md')),
    ];
    for (const path of paths) expect(existsSync(join(dir, path)), `${pack}/${path}`).toBe(true);
  });

  it('has an executable scaffold script', () => {
    expect(() => {
      accessSync(join(dir, String(scaffold?.script)), constants.X_OK);
    }).not.toThrow();
  });

  it('pack skills have a name and description', () => {
    for (const skill of stringList(manifest.skills)) {
      const { frontmatter } = readMarkdown(join(dir, skill, 'SKILL.md'));
      expect(frontmatter.name).toBe(skill.split('/').pop());
      expect(String(frontmatter.description).length).toBeGreaterThan(30);
    }
  });

  it('enforces the §16 complexity gates in its ESLint config', () => {
    const eslint = readMarkdown(join(dir, 'config', 'eslint.config.js')).body;
    expect(eslint).toContain("'sonarjs/cognitive-complexity': ['error', 15]");
    expect(eslint).toContain("complexity: ['error', 10]");
  });
});
