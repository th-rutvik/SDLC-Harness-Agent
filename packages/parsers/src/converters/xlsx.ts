import { markdownTable, tidy } from '../markdown.js';
import type { Converter } from '../types.js';
import { asArray, get, openZip, readXml, textOf, type XmlNode } from './ooxml.js';

/** Column letters → zero-based index ("A" → 0, "AB" → 27). */
export function columnIndex(ref: string): number {
  let n = 0;
  for (let i = 0; i < ref.length; i++) {
    const code = ref.charCodeAt(i);
    if (code < 65 || code > 90) break; // stop at the row number
    n = n * 26 + (code - 64);
  }
  return Math.max(n, 1) - 1;
}

function sharedStrings(doc: XmlNode | null): string[] {
  return asArray(get(doc, 'sst', 'si')).map((si) => {
    const direct = get(si, 't');
    if (direct !== undefined) return textOf(direct);
    return asArray(get(si, 'r'))
      .map((run) => textOf(get(run, 't')))
      .join('');
  });
}

function cellValue(cell: unknown, strings: readonly string[]): string {
  const type = get(cell, '@_t');
  if (type === 's') return strings[Number(textOf(get(cell, 'v')))] ?? '';
  if (type === 'inlineStr') return textOf(get(cell, 'is', 't'));
  return textOf(get(cell, 'v'));
}

function sheetRows(doc: XmlNode | null, strings: readonly string[]): string[][] {
  return asArray(get(doc, 'worksheet', 'sheetData', 'row'))
    .map((row) => {
      const out: (string | undefined)[] = [];
      for (const cell of asArray(get(row, 'c'))) {
        const ref = get(cell, '@_r');
        out[columnIndex(typeof ref === 'string' ? ref : 'A')] = cellValue(cell, strings);
      }
      return Array.from({ length: out.length }, (_, i) => out[i] ?? '');
    })
    .filter((row) => row.some((v) => v.trim() !== ''));
}

/** Maps sheet names to their XML paths through the workbook relationships. */
async function sheetPaths(
  zip: Awaited<ReturnType<typeof openZip>>,
): Promise<{ name: string; path: string }[]> {
  const workbook = await readXml(zip, 'xl/workbook.xml');
  const rels = await readXml(zip, 'xl/_rels/workbook.xml.rels');
  const targets = new Map(
    asArray(get(rels, 'Relationships', 'Relationship')).map((r) => [
      String(get(r, '@_Id')),
      String(get(r, '@_Target')).replace(/^\/?(xl\/)?/, 'xl/'),
    ]),
  );
  return asArray(get(workbook, 'workbook', 'sheets', 'sheet')).map((s) => ({
    name: String(get(s, '@_name')),
    path: targets.get(String(get(s, '@_r:id'))) ?? '',
  }));
}

/** XLSX → Markdown: one section and table per sheet. Formulas show their cached values. */
export const convertXlsx: Converter = async (_file, data) => {
  const zip = await openZip(data);
  const strings = sharedStrings(await readXml(zip, 'xl/sharedStrings.xml'));
  const warnings: string[] = [];
  const sections: string[] = [];
  for (const sheet of await sheetPaths(zip)) {
    const rows = sheetRows(await readXml(zip, sheet.path), strings);
    if (rows.length === 0) warnings.push(`sheet "${sheet.name}" is empty`);
    sections.push(`## Sheet: ${sheet.name}\n\n${markdownTable(rows)}`);
  }
  return { markdown: tidy(sections.join('\n\n')), tool: 'jszip+fast-xml-parser', warnings };
};
