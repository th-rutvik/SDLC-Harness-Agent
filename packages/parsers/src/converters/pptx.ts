import { tidy } from '../markdown.js';
import type { Converter } from '../types.js';
import { asArray, get, numberedFiles, openZip, readXml, textOf } from './ooxml.js';

const TITLE_TYPES = new Set(['title', 'ctrTitle']);

function paragraphs(shape: unknown): string[] {
  return asArray(get(shape, 'p:txBody', 'a:p'))
    .map((p) =>
      asArray(get(p, 'a:r'))
        .map((run) => textOf(get(run, 'a:t')))
        .join(''),
    )
    .filter((text) => text.trim() !== '');
}

function isTitle(shape: unknown): boolean {
  return TITLE_TYPES.has(String(get(shape, 'p:nvSpPr', 'p:nvPr', 'p:ph', '@_type')));
}

/** PPTX → Markdown: one heading per slide (its title), other text as bullets. Speaker notes are skipped. */
export const convertPptx: Converter = async (_file, data) => {
  const zip = await openZip(data);
  const slides = numberedFiles(zip, /^ppt\/slides\/slide\d+\.xml$/);
  const warnings: string[] = [];
  const sections: string[] = [];

  for (const [i, path] of slides.entries()) {
    const shapes = asArray(get(await readXml(zip, path), 'p:sld', 'p:cSld', 'p:spTree', 'p:sp'));
    const title = shapes.filter(isTitle).flatMap(paragraphs).join(' ');
    const bullets = shapes.filter((s) => !isTitle(s)).flatMap(paragraphs);
    if (!title && bullets.length === 0)
      warnings.push(`slide ${i + 1} has no text (image only?): read it with vision`);
    const titleSuffix = title ? `: ${title}` : '';
    const heading = `## Slide ${i + 1}${titleSuffix}`;
    sections.push([heading, '', ...bullets.map((b) => `- ${b}`)].join('\n'));
  }
  return { markdown: tidy(sections.join('\n\n')), tool: 'jszip+fast-xml-parser', warnings };
};
