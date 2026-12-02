import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * Where the plugin content (agents, skills, templates, stack packs) lives:
 * SPRINTFORGE_PLUGIN_DIR, else the monorepo root this CLI was built in.
 */
export function resolvePluginDir(env: NodeJS.ProcessEnv = process.env): string {
  const fromEnv = env.SPRINTFORGE_PLUGIN_DIR;
  if (fromEnv) return resolve(fromEnv);
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(dir, '.claude-plugin', 'plugin.json'))) return dir;
    dir = dirname(dir);
  }
  throw new Error(
    'Cannot find the SprintForge plugin files. Set SPRINTFORGE_PLUGIN_DIR to the plugin folder.',
  );
}

/**
 * The CLI, server and dashboard use an Anthropic API key, or Amazon Bedrock or
 * Google Vertex AI — never a claude.ai login (DECISIONS D-010).
 */
export function modelAccessProblem(env: NodeJS.ProcessEnv = process.env): string | null {
  if (env.ANTHROPIC_API_KEY) return null;
  if (env.CLAUDE_CODE_USE_BEDROCK === '1' || env.CLAUDE_CODE_USE_VERTEX === '1') return null;
  return 'No model access: set ANTHROPIC_API_KEY (or CLAUDE_CODE_USE_BEDROCK=1 / CLAUDE_CODE_USE_VERTEX=1). A claude.ai login is not used by the CLI.';
}
