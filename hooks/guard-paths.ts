/**
 * PreToolUse hook for Edit/Write (DECISIONS.md D-028): per-agent path allow-lists,
 * so QA, reviewers and writers cannot change application source code.
 *
 * NOT YET ENABLED in hooks.json: the hook-input field that names the calling
 * subagent must be verified against the current Claude Code docs first (D-032).
 * Until then this module is tested logic only.
 */
import {
  BLOCK_EXIT_CODE,
  isMainModule,
  parseHookInput,
  readStdin,
  toolInputString,
} from './lib/io.ts';

/** Glob-like prefixes (relative to the project root) each restricted agent may write. */
export const WRITE_ALLOW: Readonly<Record<string, readonly string[]>> = {
  'qa-engineer': [
    'e2e/',
    'tests/contract/',
    'tests/perf/',
    '.forge/sprints/',
    '.forge/tickets/',
    'playwright.config.',
  ],
  'tech-writer': ['README.md', 'docs/', '.forge/REUSE_REGISTRY.md', 'CHANGELOG.md'],
  'document-analyst': ['.forge/docs/'],
  'product-manager': ['.forge/docs/', '.forge/sprints/'],
  'codebase-analyst': ['.forge/docs/as-is/'],
  'change-manager': ['.forge/changes/', '.forge/tickets/'],
  'ui-ux-designer': ['.forge/docs/design/ui/'],
};

/** Agents that must never write anything (§2.5). */
export const READ_ONLY_AGENTS: ReadonlySet<string> = new Set([
  'code-reviewer',
  'security-reviewer',
]);

export interface PathDecision {
  allowed: boolean;
  reason?: string;
}

/** Strips the plugin namespace: "forge:qa-engineer" → "qa-engineer". */
export function agentName(raw: string | undefined): string | undefined {
  return raw?.split(':').pop();
}

function relativeTo(projectDir: string, filePath: string): string {
  const root = projectDir.endsWith('/') ? projectDir : `${projectDir}/`;
  return filePath.startsWith(root) ? filePath.slice(root.length) : filePath;
}

export function checkWrite(
  agent: string | undefined,
  filePath: string,
  projectDir: string,
): PathDecision {
  const name = agentName(agent);
  if (name === undefined) return { allowed: true }; // main session (Orchestrator) or unknown caller
  if (READ_ONLY_AGENTS.has(name))
    return { allowed: false, reason: `${name} is read-only and may not write files` };
  const allow = WRITE_ALLOW[name];
  if (!allow) return { allowed: true };
  const rel = relativeTo(projectDir, filePath);
  if (rel.includes('..'))
    return { allowed: false, reason: `${name} may not write outside the project` };
  return allow.some((prefix) => rel.startsWith(prefix))
    ? { allowed: true }
    : { allowed: false, reason: `${name} may only write to: ${allow.join(', ')} (tried ${rel})` };
}

async function main(): Promise<void> {
  const input = parseHookInput(await readStdin());
  const filePath = toolInputString(input, 'file_path') ?? toolInputString(input, 'notebook_path');
  if (filePath === undefined) return;
  const agent = typeof input.agent_type === 'string' ? input.agent_type : undefined;
  const projectDir =
    process.env.CLAUDE_PROJECT_DIR ?? (typeof input.cwd === 'string' ? input.cwd : '');
  const decision = checkWrite(agent, filePath, projectDir);
  if (!decision.allowed) {
    console.error(`[sprintforge guard-paths] ${decision.reason ?? 'write blocked'}`);
    process.exitCode = BLOCK_EXIT_CODE;
  }
}

if (isMainModule(import.meta.url)) {
  await main();
}
