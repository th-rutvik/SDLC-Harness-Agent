import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

/** Exit code that tells Claude Code to block the action and show stderr to Claude. */
export const BLOCK_EXIT_CODE = 2;

export async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : (chunk as Buffer));
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** Parses hook input JSON. Returns an empty object for empty or invalid input. */
export function parseHookInput(raw: string): Record<string, unknown> {
  if (!raw.trim()) return {};
  try {
    const value: unknown = JSON.parse(raw);
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Reads a string field from `tool_input`, if present. */
export function toolInputString(input: Record<string, unknown>, key: string): string | undefined {
  const toolInput = input.tool_input;
  if (typeof toolInput !== 'object' || toolInput === null) return undefined;
  const value = (toolInput as Record<string, unknown>)[key];
  return typeof value === 'string' ? value : undefined;
}

/** True when the given module URL is the script Node was started with. */
export function isMainModule(moduleUrl: string): boolean {
  const entry = process.argv[1];
  return entry !== undefined && pathToFileURL(resolve(entry)).href === moduleUrl;
}
