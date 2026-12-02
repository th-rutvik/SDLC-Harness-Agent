import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { promisify } from 'node:util';

import { convertDocx, convertHtml } from './converters/html.js';
import { convertImage } from './converters/image.js';
import { convertPdf } from './converters/pdf.js';
import { convertPptx } from './converters/pptx.js';
import { convertCsv, convertText } from './converters/simple.js';
import { convertXlsx } from './converters/xlsx.js';
import { tidy } from './markdown.js';
import type { Converter, DocumentKind, ParsedDocument, ParseOptions } from './types.js';

const run = promisify(execFile);

const KIND_BY_EXTENSION: Readonly<Record<string, DocumentKind>> = {
  '.pdf': 'pdf',
  '.docx': 'docx',
  '.xlsx': 'xlsx',
  '.csv': 'csv',
  '.pptx': 'pptx',
  '.png': 'image',
  '.jpg': 'image',
  '.jpeg': 'image',
  '.webp': 'image',
  '.html': 'html',
  '.htm': 'html',
  '.md': 'markdown',
  '.markdown': 'markdown',
  '.txt': 'text',
};

const CONVERTERS: Readonly<Record<DocumentKind, Converter>> = {
  pdf: convertPdf,
  docx: convertDocx,
  xlsx: convertXlsx,
  csv: convertCsv,
  pptx: convertPptx,
  image: convertImage,
  html: convertHtml,
  markdown: convertText,
  text: convertText,
};

export const SUPPORTED_EXTENSIONS = Object.keys(KIND_BY_EXTENSION);

export function kindOf(file: string): DocumentKind | null {
  return KIND_BY_EXTENSION[extname(file).toLowerCase()] ?? null;
}

/** Converts with Microsoft MarkItDown's CLI when it is installed; null when it isn't or fails. */
export async function tryMarkItDown(file: string): Promise<string | null> {
  try {
    const { stdout } = await run('markitdown', [file], {
      timeout: 120_000,
      maxBuffer: 50 * 1024 * 1024,
    });
    return stdout.trim() === '' ? null : tidy(stdout);
  } catch {
    return null;
  }
}

/** Converts one requirement document to Markdown (the Section 8 parser toolchain). */
export async function parseDocument(
  file: string,
  options: ParseOptions = {},
): Promise<ParsedDocument> {
  const kind = kindOf(file);
  if (kind === null) {
    throw new Error(
      `Unsupported file type: ${file}. Supported: ${SUPPORTED_EXTENSIONS.join(', ')}`,
    );
  }

  const useMarkItDown = options.preferMarkItDown === true && kind !== 'markdown' && kind !== 'text';
  if (useMarkItDown) {
    const markdown = await tryMarkItDown(file);
    if (markdown !== null)
      return { source: file, kind, markdown, tool: 'markitdown', warnings: [] };
  }

  if (kind === 'image' && options.ocr === false) {
    return {
      source: file,
      kind,
      markdown: '',
      tool: 'none',
      warnings: ['OCR disabled: read this image with vision'],
    };
  }

  const converted = await CONVERTERS[kind](file, await readFile(file));
  const fallbackNote = useMarkItDown
    ? ['MarkItDown not available; used the built-in converter']
    : [];
  return { source: file, kind, ...converted, warnings: [...fallbackNote, ...converted.warnings] };
}
