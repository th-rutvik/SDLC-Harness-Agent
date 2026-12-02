/**
 * SubagentStop hook (PROJECT_BRIEF.md §19 Hooks).
 *
 * Phase 1 stub: accepts every result. Build-plan Phase 3 adds the real work:
 * validate the agent's JSON against its Zod schema (retry up to 2 times, then
 * escalate), update state, tickets and traceability, commit `.forge/`, and
 * record usage.
 */
import { isMainModule, readStdin } from './lib/io.ts';

async function main(): Promise<void> {
  // Drain stdin so Claude Code never blocks writing the hook input.
  await readStdin();
}

if (isMainModule(import.meta.url)) {
  await main();
}
