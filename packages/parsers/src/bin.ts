#!/usr/bin/env node
/**
 * sprintforge-parse <file...> [--project <dir>] [--markitdown] [--no-ocr]
 * Converts requirement documents into <project>/.forge/docs/source/*.md plus manifest.json.
 */
import { resolve } from 'node:path';

import { prepareSources } from './prepare.js';

interface Args {
  files: string[];
  project: string;
  markitdown: boolean;
  ocr: boolean;
}

export function parseArgs(argv: readonly string[]): Args {
  const args: Args = { files: [], project: process.cwd(), markitdown: false, ocr: true };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? '';
    if (arg === '--project') args.project = resolve(argv[++i] ?? '.');
    else if (arg === '--markitdown') args.markitdown = true;
    else if (arg === '--no-ocr') args.ocr = false;
    else args.files.push(resolve(arg));
  }
  return args;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.files.length === 0) {
    console.error('usage: sprintforge-parse <file...> [--project <dir>] [--markitdown] [--no-ocr]');
    process.exitCode = 2;
    return;
  }
  const manifest = await prepareSources(args.project, args.files, {
    preferMarkItDown: args.markitdown,
    ocr: args.ocr,
  });
  for (const entry of manifest) {
    console.log(`${entry.output}  (${entry.kind}, ${entry.tool}, ${entry.characters} chars)`);
    for (const warning of entry.warnings) console.log(`  ! ${warning}`);
  }
}

await main();
