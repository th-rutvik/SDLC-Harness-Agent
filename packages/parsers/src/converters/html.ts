import { gfm } from '@joplin/turndown-plugin-gfm';
import mammoth from 'mammoth';
import TurndownService from 'turndown';

import { tidy } from '../markdown.js';
import type { Converter } from '../types.js';

/** HTML → Markdown with GFM tables. */
export function htmlToMarkdown(html: string): string {
  const service = new TurndownService({
    headingStyle: 'atx',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
  });
  service.use(gfm);
  return tidy(service.turndown(html));
}

export const convertHtml: Converter = (_file, data) =>
  Promise.resolve({
    markdown: htmlToMarkdown(data.toString('utf8')),
    tool: 'turndown',
    warnings: [],
  });

/** DOCX → HTML (mammoth keeps headings, lists and tables) → Markdown. */
export const convertDocx: Converter = async (_file, data) => {
  const result = await mammoth.convertToHtml(
    { buffer: data },
    {
      styleMap: ["p[style-name='Title'] => h1.title:fresh", "p[style-name='Subtitle'] => h2:fresh"],
    },
  );
  const warnings = result.messages.map((m) => `mammoth ${m.type}: ${m.message}`);
  return { markdown: htmlToMarkdown(result.value), tool: 'mammoth+turndown', warnings };
};
