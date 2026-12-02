import Papa from 'papaparse';

import { markdownTable, tidy } from '../markdown.js';
import type { Converter } from '../types.js';

/** CSV → one Markdown table. */
export const convertCsv: Converter = (_file, data) => {
  const parsed = Papa.parse<string[]>(data.toString('utf8'), { skipEmptyLines: true });
  const warnings = parsed.errors.map((e) => `csv row ${e.row ?? '?'}: ${e.message}`);
  return Promise.resolve({
    markdown: tidy(markdownTable(parsed.data)),
    tool: 'papaparse',
    warnings,
  });
};

/** Markdown and plain text pass through unchanged (normalized line endings). */
export const convertText: Converter = (_file, data) =>
  Promise.resolve({
    markdown: tidy(data.toString('utf8').replace(/\r\n/g, '\n')),
    tool: 'passthrough',
    warnings: [],
  });
