import { extractText, getDocumentProxy } from 'unpdf';

import { tidy } from '../markdown.js';
import type { Converter } from '../types.js';

/** PDF → Markdown, one section per page, keeping page numbers for source references. */
export const convertPdf: Converter = async (_file, data) => {
  const pdf = await getDocumentProxy(new Uint8Array(data));
  const { totalPages, text } = await extractText(pdf, { mergePages: false });
  const warnings: string[] = [];
  const sections = text.map((pageText, i) => {
    const page = i + 1;
    if (pageText.trim() === '')
      warnings.push(`page ${page} has no text layer (scanned?): read it with vision or OCR`);
    return `## Page ${page}\n\n${pageText.trim()}`;
  });
  return {
    markdown: tidy(`<!-- ${totalPages} page(s) -->\n\n${sections.join('\n\n')}`),
    tool: 'unpdf',
    warnings,
  };
};
