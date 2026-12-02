import { XMLParser } from 'fast-xml-parser';
import JSZip from 'jszip';

/** Elements that can repeat in OOXML and must always parse as arrays. */
const ARRAY_TAGS = new Set([
  'sheet',
  'row',
  'c',
  'si',
  'r',
  'sp',
  'p:sp',
  'a:p',
  'a:r',
  'Relationship',
]);

export const xml = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  textNodeName: '#text',
  parseTagValue: false,
  isArray: (name) => ARRAY_TAGS.has(name),
});

export type XmlNode = Record<string, unknown>;

export async function openZip(data: Buffer): Promise<JSZip> {
  return JSZip.loadAsync(data);
}

export async function readXml(zip: JSZip, path: string): Promise<XmlNode | null> {
  const file = zip.file(path);
  if (!file) return null;
  return xml.parse(await file.async('string')) as XmlNode;
}

/** Safe nested lookup: get(node, 'a', 'b'). */
export function get(node: unknown, ...keys: string[]): unknown {
  let current: unknown = node;
  for (const key of keys) {
    if (typeof current !== 'object' || current === null) return undefined;
    current = (current as Record<string, unknown>)[key];
  }
  return current;
}

export function asArray(value: unknown): unknown[] {
  if (value === undefined || value === null) return [];
  return Array.isArray(value) ? value : [value];
}

/** Text of a node that may be a string or an object with a #text child. */
export function textOf(value: unknown): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (typeof value === 'object' && value !== null) return textOf((value as XmlNode)['#text'] ?? '');
  return '';
}

/** Files under a folder, sorted by the number in their name (slide2 before slide10). */
export function numberedFiles(zip: JSZip, pattern: RegExp): string[] {
  return Object.keys(zip.files)
    .filter((name) => pattern.test(name))
    .sort((a, b) => trailingNumber(a) - trailingNumber(b));
}

/** The number just before ".xml" ("ppt/slides/slide12.xml" → 12). Linear scan, no regex. */
export function trailingNumber(name: string): number {
  const stem = name.endsWith('.xml') ? name.slice(0, -4) : name;
  let start = stem.length;
  while (start > 0 && stem.charCodeAt(start - 1) >= 48 && stem.charCodeAt(start - 1) <= 57) start--;
  return start === stem.length ? 0 : Number(stem.slice(start));
}
