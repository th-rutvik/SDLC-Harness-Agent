import { execFile } from 'node:child_process';
import { cp, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

import { forgePaths } from '@sprintforge/core';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';

import type { DelegateDeps } from '../delegate.js';
import { readJsonFile, writeJsonFile } from '../project.js';

const run = promisify(execFile);

const PackSchema = z.object({
  name: z.string(),
  requiredTools: z
    .array(z.object({ name: z.string(), check: z.string(), optional: z.boolean().default(false) }))
    .default([]),
  skills: z.array(z.string()).default([]),
});

export interface ToolStatus {
  name: string;
  status: 'ready' | 'missing';
  optional: boolean;
  version: string | null;
  fix: string | null;
}

export interface Toolchain {
  packs: string[];
  stack: Record<string, unknown>;
  noPack: string[];
  clis: ToolStatus[];
  skills: string[];
  mcpServers: { name: string; status: 'recommended' }[];
  checkedAt: string | null;
}

const RECOMMENDED_MCP = ['playwright', 'chrome-devtools', 'markitdown'];

async function readPack(
  pluginDir: string,
  pack: string,
): Promise<z.infer<typeof PackSchema> | null> {
  try {
    return PackSchema.parse(
      parseYaml(await readFile(join(pluginDir, 'stack-packs', pack, 'pack.yaml'), 'utf8')),
    );
  } catch {
    return null;
  }
}

/** Runs a tool's version check, e.g. "pnpm --version". */
export async function checkTool(
  name: string,
  check: string,
  optional: boolean,
): Promise<ToolStatus> {
  const [command, ...args] = check.split(' ');
  try {
    const { stdout } = await run(command ?? name, args, { timeout: 15_000 });
    return {
      name,
      status: 'ready',
      optional,
      version: stdout.trim().split('\n')[0] ?? null,
      fix: null,
    };
  } catch {
    return {
      name,
      status: 'missing',
      optional,
      version: null,
      fix: `install ${name}, then run: ${check}`,
    };
  }
}

async function readToolchain(root: string): Promise<Toolchain> {
  try {
    return (await readJsonFile(join(root, forgePaths.toolchain))) as Toolchain;
  } catch {
    return {
      packs: [],
      stack: {},
      noPack: [],
      clis: [],
      skills: [],
      mcpServers: [],
      checkedAt: null,
    };
  }
}

/**
 * TOOL_SETUP (§6): records the chosen packs, copies each pack's skills into the
 * project's `.claude/skills/`, and health-checks the CLIs the packs need.
 * With `writeOnly`, only records the architect's choice (called after STACK_PROPOSAL).
 */
export async function setupToolchain(
  deps: DelegateDeps,
  architectData: Record<string, unknown> | null,
  options: { writeOnly: boolean },
): Promise<Toolchain> {
  const { root, pluginDir } = deps.project;
  const toolchain = await readToolchain(root);
  if (architectData) {
    toolchain.packs = z.array(z.string()).catch([]).parse(architectData.packs);
    toolchain.stack = z.record(z.string(), z.unknown()).catch({}).parse(architectData.stack);
  }
  if (!options.writeOnly) await installPacks(toolchain, root, pluginDir);
  await writeJsonFile(join(root, forgePaths.toolchain), toolchain);
  return toolchain;
}

async function installPacks(toolchain: Toolchain, root: string, pluginDir: string): Promise<void> {
  toolchain.noPack = [];
  toolchain.clis = [];
  toolchain.skills = [];
  for (const name of toolchain.packs) {
    const pack = await readPack(pluginDir, name);
    if (!pack) {
      toolchain.noPack.push(name);
      continue;
    }
    for (const skill of pack.skills) {
      const skillName = skill.split('/').pop() ?? skill;
      await cp(
        join(pluginDir, 'stack-packs', name, skill),
        join(root, '.claude', 'skills', skillName),
        { recursive: true },
      );
      toolchain.skills.push(skillName);
    }
    for (const tool of pack.requiredTools) {
      if (!toolchain.clis.some((c) => c.name === tool.name)) {
        toolchain.clis.push(await checkTool(tool.name, tool.check, tool.optional));
      }
    }
  }
  toolchain.mcpServers = RECOMMENDED_MCP.map((name) => ({ name, status: 'recommended' }));
  toolchain.checkedAt = new Date().toISOString();
}
