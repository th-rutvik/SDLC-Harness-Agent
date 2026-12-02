import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { createWorker } from 'tesseract.js';

import { tidy } from '../markdown.js';
import type { Converter } from '../types.js';

const require = createRequire(import.meta.url);

/** English language data ships on npm (@tesseract.js-data/eng), so OCR works offline. */
function englishLangPath(): string {
  return join(dirname(require.resolve('@tesseract.js-data/eng/package.json')), '4.0.0_best_int');
}

/**
 * Image → Markdown through OCR (tesseract.js). OCR reads text, not diagrams:
 * the warning tells the document-analyst to also look at the image with vision.
 */
export const convertImage: Converter = async (file, data) => {
  const worker = await createWorker('eng', 1, {
    langPath: englishLangPath(),
    cacheMethod: 'none',
    gzip: true,
  });
  try {
    const { data: result } = await worker.recognize(data);
    const text = result.text.trim();
    const warnings = [
      `OCR text from ${file}; check diagrams and layout with vision (confidence ${Math.round(result.confidence)}%)`,
    ];
    if (text === '') warnings.push('OCR found no text');
    return { markdown: tidy(`<!-- OCR -->\n\n${text}`), tool: 'tesseract.js', warnings };
  } finally {
    await worker.terminate();
  }
};
