import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import { checkStartOutput } from './check-start-output.ts';

const PRD = `---
artifact: PRD
version: 1.0.0
status: draft
changelog:
  - version: 1.0.0
    summary: Initial PRD.
---
# Store
| FR-001 | Add to cart | Must |
- Given an in-stock product, When the shopper clicks Add, Then the cart count is 1
## 13. Version history
`;

const dirs: string[] = [];
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
});

function project(files: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'forge-start-'));
  dirs.push(dir);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(join(dir, path, '..'), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
  return dir;
}

const complete = (inputType: string) => ({
  '.forge/intake.json': JSON.stringify({ inputType, summary: 'A store', mode: 'autopilot' }),
  '.forge/docs/PRD.md': PRD,
  '.forge/state.json': JSON.stringify({ state: 'PRD_REVIEW' }),
  '.forge/logs/events.jsonl': '{"from":"INTAKE","to":"DISCOVERY"}\n',
});

describe('checkStartOutput', () => {
  it('passes a complete idea-path run', () => {
    expect(checkStartOutput(project(complete('idea')), 'idea')).toEqual([]);
  });

  it('requires the requirements extract on the document path', () => {
    const dir = project(complete('document'));
    expect(checkStartOutput(dir, 'document')).toEqual([
      'path A: .forge/docs/REQUIREMENTS_EXTRACT.json is missing',
    ]);
    writeFileSync(join(dir, '.forge/docs/REQUIREMENTS_EXTRACT.json'), '{}');
    expect(checkStartOutput(dir, 'document')).toEqual([]);
  });

  it('reports an empty project', () => {
    const problems = checkStartOutput(project({}), 'idea');
    expect(problems).toContain('.forge/intake.json is missing or not valid JSON');
    expect(problems).toContain('.forge/docs/PRD.md is missing');
  });

  it('rejects an unversioned PRD and the wrong input type', () => {
    const dir = project({
      ...complete('document'),
      '.forge/docs/PRD.md': '# PRD\nno front matter',
    });
    const problems = checkStartOutput(dir, 'idea');
    expect(problems).toContain('intake.inputType is document, expected idea');
    expect(problems).toContain('PRD front matter lacks "version: 1.0.0"');
  });
});
