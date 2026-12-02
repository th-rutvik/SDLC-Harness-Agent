import { parse, stringify } from 'yaml';

import { ArtifactFrontMatterSchema, type ArtifactFrontMatter } from '../schemas/artifact.js';

export interface MarkdownWithFrontMatter {
  frontMatter: Record<string, unknown>;
  body: string;
}

const FRONT_MATTER = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/;

/** Splits YAML front matter from a Markdown document. Missing front matter gives `{}`. */
export function splitFrontMatter(text: string): MarkdownWithFrontMatter {
  const match = FRONT_MATTER.exec(text);
  if (!match) return { frontMatter: {}, body: text };
  const parsed: unknown = parse(match[1] ?? '');
  const frontMatter =
    typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  // renderArtifact writes one blank line after the front matter; drop exactly that one.
  return { frontMatter, body: text.slice(match[0].length).replace(/^\r?\n/, '') };
}

/** Parses and validates an artifact's front matter. Throws a readable error when invalid. */
export function parseArtifact(text: string): { meta: ArtifactFrontMatter; body: string } {
  const { frontMatter, body } = splitFrontMatter(text);
  const result = ArtifactFrontMatterSchema.safeParse(frontMatter);
  if (!result.success) {
    const issues = result.error.issues.map((i) => `${i.path.join('.') || '(root)'}: ${i.message}`);
    throw new Error(`Invalid artifact front matter: ${issues.join('; ')}`);
  }
  return { meta: result.data, body };
}

/** Renders front matter and body back into one Markdown document. */
export function renderArtifact(
  meta: ArtifactFrontMatter | Record<string, unknown>,
  body: string,
): string {
  const yaml = stringify(meta, { lineWidth: 0 }).trimEnd();
  const cleanBody = body.startsWith('\n') ? body.slice(1) : body;
  return `---\n${yaml}\n---\n\n${cleanBody}`;
}
