import { mkdir, writeFile } from 'node:fs/promises';
import { basename, join, relative } from 'node:path';

import { parseDocument } from './parse.js';
import type { DocumentKind, ParseOptions } from './types.js';

export const SOURCE_DIR = join('.forge', 'docs', 'source');

export interface SourceManifestEntry {
  source: string;
  output: string;
  kind: DocumentKind;
  tool: string;
  characters: number;
  warnings: string[];
}

/** Safe output name: "Online Store PRD.pdf" → "online-store-prd.pdf.md". */
export function outputName(file: string): string {
  return `${slugify(basename(file)) || 'document'}.md`;
}

/** Lower-case letters, digits and dots; other runs become one "-"; no "-" next to "." or at the ends. */
function slugify(name: string): string {
  let out = '';
  for (const ch of name.toLowerCase()) out = appendSlugChar(out, ch);
  return out.endsWith('-') ? out.slice(0, -1) : out;
}

const isSlugChar = (ch: string) =>
  (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9') || ch === '.';

function appendSlugChar(out: string, ch: string): string {
  if (isSlugChar(ch)) return (ch === '.' && out.endsWith('-') ? out.slice(0, -1) : out) + ch;
  const canDash = out !== '' && !out.endsWith('-') && !out.endsWith('.');
  return canDash ? `${out}-` : out;
}

/**
 * Converts each requirement document into `.forge/docs/source/<name>.md` and
 * writes `manifest.json`. This is step 1 of the document-analyst flow (§3.1):
 * the agent extracts requirements from these Markdown files.
 */
export async function prepareSources(
  projectRoot: string,
  files: readonly string[],
  options: ParseOptions = {},
): Promise<SourceManifestEntry[]> {
  const dir = join(projectRoot, SOURCE_DIR);
  await mkdir(dir, { recursive: true });
  const manifest: SourceManifestEntry[] = [];

  for (const file of files) {
    const parsed = await parseDocument(file, options);
    const output = join(SOURCE_DIR, outputName(file));
    const header = `<!-- source: ${basename(file)} | kind: ${parsed.kind} | converted by: ${parsed.tool} -->\n\n`;
    await writeFile(join(projectRoot, output), header + parsed.markdown);
    manifest.push({
      source: relative(projectRoot, file) || file,
      output,
      kind: parsed.kind,
      tool: parsed.tool,
      characters: parsed.markdown.length,
      warnings: parsed.warnings,
    });
  }

  await writeFile(join(dir, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
