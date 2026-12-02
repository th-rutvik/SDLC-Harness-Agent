import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { columnIndex } from './converters/xlsx.js';
import { escapeCell, markdownTable } from './markdown.js';
import { kindOf, parseDocument } from './parse.js';
import { outputName, prepareSources, SOURCE_DIR } from './prepare.js';

const examples = fileURLToPath(new URL('../../../examples/', import.meta.url));
const example = (name: string) => join(examples, name);

/** Golden content each example must keep after conversion (Phase 4 "done when"). */
const GOLDEN: Readonly<Record<string, { kind: string; must: (string | RegExp)[] }>> = {
  'online-store-prd.pdf': {
    kind: 'pdf',
    must: [
      '## Page 1',
      '## Page 2',
      'Ridgeline Roasters',
      'one discount code per order',
      'US dollars only',
      'Germany and France',
      /Packed.*Bags are packed/,
    ],
  },
  'admin-dashboard-brief.docx': {
    kind: 'docx',
    must: [
      '# Harbor Freight Co-op Fleet Admin Dashboard: Brief',
      '# Users and roles',
      'A van in maintenance cannot be assigned',
      'Microsoft 365',
      'keyboard only',
    ],
  },
  'event-booking-requirements.xlsx': {
    kind: 'xlsx',
    must: [
      '## Sheet: Requirements',
      '| ID | Requirement | Priority | Notes |',
      '| R2 | Visitors can book up to 6 seats per event | Must | Seat limit per order |',
      '## Sheet: Risks',
      'Seat holds with expiry',
    ],
  },
  'event-booking-kickoff.pptx': {
    kind: 'pptx',
    must: [
      '## Slide 1: Lanternfield Events: booking site kickoff',
      '## Slide 3: Must have',
      '- Book up to 6 seats',
      '- Launch in 10 weeks',
    ],
  },
  'whiteboard-note.png': {
    kind: 'image',
    must: [/seats left/i, /refunds within 14 days/i],
  },
  'team-wiki-brief.md': {
    kind: 'markdown',
    must: ['# Brief: Lightweight team wiki for Quillstone Studio', 'Full-text search'],
  },
};

describe('parseDocument: every example converts with its key content', () => {
  it.each(Object.entries(GOLDEN))(
    '%s',
    async (file, golden) => {
      const doc = await parseDocument(example(file));
      expect(doc.kind).toBe(golden.kind);
      for (const expected of golden.must) {
        if (typeof expected === 'string') expect(doc.markdown).toContain(expected);
        else expect(doc.markdown).toMatch(expected);
      }
      expect(doc.warnings.filter((w) => w.startsWith('mammoth'))).toEqual([]);
    },
    60_000,
  );

  it('flags OCR output so the agent also uses vision', async () => {
    const doc = await parseDocument(example('whiteboard-note.png'));
    expect(doc.tool).toBe('tesseract.js');
    expect(doc.warnings[0]).toMatch(/check diagrams and layout with vision/);
  }, 60_000);

  it('can skip OCR', async () => {
    const doc = await parseDocument(example('whiteboard-note.png'), { ocr: false });
    expect(doc).toMatchObject({ markdown: '', tool: 'none' });
  });

  it('rejects unsupported types', async () => {
    await expect(parseDocument('notes.key')).rejects.toThrow(/Unsupported file type/);
  });

  it('falls back to the built-in converter when MarkItDown is unavailable or used', async () => {
    const doc = await parseDocument(example('event-booking-kickoff.pptx'), {
      preferMarkItDown: true,
    });
    expect(['markitdown', 'jszip+fast-xml-parser']).toContain(doc.tool);
    expect(doc.markdown).toMatch(/Book up to 6 seats/);
  }, 120_000);
});

describe('prepareSources (document-analyst step 1)', () => {
  let project: string;
  beforeAll(async () => {
    project = await mkdtemp(join(tmpdir(), 'forge-parse-'));
  });
  afterAll(async () => {
    await rm(project, { recursive: true, force: true });
  });

  it('writes one Markdown file per document plus a manifest', async () => {
    const csv = join(project, 'backlog.csv');
    await writeFile(csv, 'ID,Need\nN1,"Export orders, as CSV"\n');
    const manifest = await prepareSources(project, [example('online-store-prd.pdf'), csv]);

    expect(manifest.map((m) => m.output)).toEqual([
      join(SOURCE_DIR, 'online-store-prd.pdf.md'),
      join(SOURCE_DIR, 'backlog.csv.md'),
    ]);
    const pdf = await readFile(join(project, SOURCE_DIR, 'online-store-prd.pdf.md'), 'utf8');
    expect(
      pdf.startsWith('<!-- source: online-store-prd.pdf | kind: pdf | converted by: unpdf -->'),
    ).toBe(true);
    const csvMd = await readFile(join(project, SOURCE_DIR, 'backlog.csv.md'), 'utf8');
    expect(csvMd).toContain('| N1 | Export orders, as CSV |');
    const saved = JSON.parse(
      await readFile(join(project, SOURCE_DIR, 'manifest.json'), 'utf8'),
    ) as unknown[];
    expect(saved).toHaveLength(2);
  }, 60_000);
});

describe('helpers', () => {
  it.each([
    ['report.PDF', 'pdf'],
    ['scan.jpeg', 'image'],
    ['brief.markdown', 'markdown'],
    ['deck.key', null],
  ])('kindOf(%s) = %s', (file, kind) => {
    expect(kindOf(file)).toBe(kind);
  });

  it.each([
    ['A1', 0],
    ['Z9', 25],
    ['AA3', 26],
    ['AB12', 27],
  ])('columnIndex(%s) = %d', (ref, index) => {
    expect(columnIndex(ref)).toBe(index);
  });

  it('builds safe tables', () => {
    expect(escapeCell('a|b\nc')).toBe('a\\|b<br>c');
    expect(markdownTable([['H1', 'H2'], ['only one']])).toBe(
      '| H1 | H2 |\n| --- | --- |\n| only one |  |',
    );
    expect(markdownTable([])).toBe('');
  });

  it('makes safe output names', () => {
    expect(outputName('/x/Online Store PRD (v2).pdf')).toBe('online-store-prd-v2.pdf.md');
    expect(outputName('/x/../../etc')).toBe('etc.md');
  });
});
