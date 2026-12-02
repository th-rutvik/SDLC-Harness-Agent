import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parse as parseYaml } from 'yaml';

export const repoRoot = fileURLToPath(new URL('../..', import.meta.url));

export const repoPath = (...parts: string[]): string => join(repoRoot, ...parts);

export interface MarkdownDoc {
  frontmatter: Record<string, unknown>;
  body: string;
}

/** Splits a Markdown file into YAML front matter and body. */
export function readMarkdown(path: string): MarkdownDoc {
  const text = readFileSync(path, 'utf8');
  const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(text);
  if (!match) return { frontmatter: {}, body: text };
  const parsed: unknown = parseYaml(match[1] ?? '');
  const frontmatter =
    typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
  return { frontmatter, body: match[2] ?? '' };
}

/** Reads a YAML file into a plain object. */
export function readYaml(path: string): Record<string, unknown> {
  const parsed: unknown = parseYaml(readFileSync(path, 'utf8'));
  return typeof parsed === 'object' && parsed !== null ? (parsed as Record<string, unknown>) : {};
}

/** Normalizes a tools field (comma string or list) into a list of names. */
export function toolList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value === 'string') {
    return value
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }
  return [];
}

export function stringList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}

export function listDirs(path: string): string[] {
  return readdirSync(path).filter((name) => statSync(join(path, name)).isDirectory());
}

export function listFiles(path: string, ext: string): string[] {
  return readdirSync(path).filter((name) => name.endsWith(ext));
}

/** Plugin skill names, namespaced the way agents reference them. */
export function pluginSkillNames(): Set<string> {
  return new Set(
    listDirs(repoPath('skills'))
      .filter((dir) => existsSync(repoPath('skills', dir, 'SKILL.md')))
      .map((dir) => `forge:${dir}`),
  );
}
