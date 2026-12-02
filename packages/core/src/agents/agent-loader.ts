import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { z } from 'zod';

import { splitFrontMatter } from '../artifacts/front-matter.js';

const toolList = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) => {
    if (v === undefined) return [];
    const list = typeof v === 'string' ? v.split(',') : v;
    return list.map((t) => t.trim()).filter(Boolean);
  });

const AgentFrontMatterSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9-]*$/),
  description: z.string().min(1),
  model: z.string().default('inherit'),
  tools: toolList,
  disallowedTools: toolList,
  skills: z.array(z.string()).default([]),
  isolation: z.literal('worktree').optional(),
  maxTurns: z.number().int().positive().optional(),
});

/** One agent from `agents/<name>.md` — the single source of truth (§2.2). */
export interface AgentDefinition {
  name: string;
  description: string;
  model: string;
  tools: string[];
  disallowedTools: string[];
  skills: string[];
  isolation: 'worktree' | null;
  maxTurns: number | null;
  /** The system prompt: the Markdown body. */
  prompt: string;
  file: string;
}

export function parseAgent(text: string, file: string): AgentDefinition {
  const { frontMatter, body } = splitFrontMatter(text);
  const result = AgentFrontMatterSchema.safeParse(frontMatter);
  if (!result.success) {
    const problems = result.error.issues.map((i) => i.path.join('.') + ': ' + i.message);
    throw new Error(`${file}: ${problems.join('; ')}`);
  }
  const fm = result.data;
  if (fm.tools.includes('Agent'))
    throw new Error(`${file}: specialists may not have the Agent tool (D-022)`);
  return {
    name: fm.name,
    description: fm.description,
    model: fm.model,
    tools: fm.tools,
    disallowedTools: fm.disallowedTools,
    skills: fm.skills,
    isolation: fm.isolation ?? null,
    maxTurns: fm.maxTurns ?? null,
    prompt: body.trim(),
    file,
  };
}

/** Loads every agent definition in a folder, keyed by name. */
export async function loadAgents(dir: string): Promise<Map<string, AgentDefinition>> {
  const files = (await readdir(dir))
    .filter((f) => f.endsWith('.md'))
    .sort((a, b) => a.localeCompare(b));
  const agents = new Map<string, AgentDefinition>();
  for (const file of files) {
    const agent = parseAgent(await readFile(join(dir, file), 'utf8'), file);
    if (agent.name !== file.replace(/\.md$/, ''))
      throw new Error(`${file}: name "${agent.name}" must match the file name`);
    agents.set(agent.name, agent);
  }
  return agents;
}

/** Applies `.forge/config.json` model overrides (§18) without mutating the definitions. */
export function withModelOverrides(
  agents: ReadonlyMap<string, AgentDefinition>,
  overrides: Readonly<Record<string, string>>,
): Map<string, AgentDefinition> {
  return new Map(
    [...agents].map(([name, agent]) => [name, { ...agent, model: overrides[name] ?? agent.model }]),
  );
}
