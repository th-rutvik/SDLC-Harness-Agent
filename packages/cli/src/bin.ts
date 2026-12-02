#!/usr/bin/env node
import { HeadlessInteraction } from '@sprintforge/orchestrator';

import { TerminalInteraction } from './interactive.js';
import { createProgram, defaultDeps } from './program.js';

const interactive = process.stdin.isTTY && process.stdout.isTTY;

const program = createProgram(
  defaultDeps({
    makeInteraction: (headless) =>
      headless || !interactive
        ? new HeadlessInteraction({ approveGates: headless })
        : new TerminalInteraction(),
  }),
);

try {
  await program.parseAsync(process.argv);
} catch (error) {
  console.error(`sprintforge: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
}
