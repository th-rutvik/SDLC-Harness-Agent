import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

import {
  ArtifactStore,
  ForgeConfigSchema,
  forgePaths,
  IntakeSchema,
  loadAgents,
  SimpleGitPort,
  TicketStore,
  withModelOverrides,
  type AgentDefinition,
  type ForgeConfig,
  type Intake,
} from '@sprintforge/core';

/** Everything a step needs about one target project. */
export interface Project {
  root: string;
  pluginDir: string;
  git: SimpleGitPort;
  store: ArtifactStore;
  tickets: TicketStore;
  config: ForgeConfig;
  intake: Intake;
  agents: ReadonlyMap<string, AgentDefinition>;
  now: () => Date;
}

export async function readJsonFile(path: string): Promise<unknown> {
  return JSON.parse(await readFile(path, 'utf8')) as unknown;
}

export async function writeJsonFile(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
}

export async function readConfig(root: string): Promise<ForgeConfig> {
  try {
    return ForgeConfigSchema.parse(await readJsonFile(join(root, forgePaths.config)));
  } catch {
    return ForgeConfigSchema.parse({});
  }
}

/** Opens a project that already has `.forge/intake.json`. */
export async function openProject(
  root: string,
  pluginDir: string,
  now: () => Date = () => new Date(),
): Promise<Project> {
  const git = new SimpleGitPort(root);
  const config = await readConfig(root);
  const intake = IntakeSchema.parse(await readJsonFile(join(root, forgePaths.intake)));
  const agents = withModelOverrides(await loadAgents(join(pluginDir, 'agents')), config.models);
  return {
    root,
    pluginDir,
    git,
    store: new ArtifactStore({ root, git, now }),
    tickets: new TicketStore(root, now),
    config,
    intake,
    agents,
    now,
  };
}

/** Creates `.forge/` with intake and config, initializes git, and commits. */
export async function initProject(
  root: string,
  intake: Intake,
  config: Partial<ForgeConfig> = {},
): Promise<void> {
  const git = new SimpleGitPort(root);
  await git.ensureRepo();
  for (const dir of [
    forgePaths.docs,
    forgePaths.tickets,
    forgePaths.sprints,
    forgePaths.changes,
    forgePaths.baselines,
  ]) {
    await mkdir(join(root, dir), { recursive: true });
  }
  await writeJsonFile(join(root, forgePaths.intake), IntakeSchema.parse(intake));
  await writeJsonFile(join(root, forgePaths.config), ForgeConfigSchema.parse(config));
  await git.commit([forgePaths.root], 'forge(INTAKE): intake recorded');
}

/** Appends an assumption the Orchestrator made because nobody answered (§8 escalation rule). */
export async function recordAssumption(
  project: Project,
  agent: string,
  id: string,
  text: string,
): Promise<void> {
  const path = join(project.root, forgePaths.assumptions);
  let existing = '';
  try {
    existing = await readFile(path, 'utf8');
  } catch {
    existing = '# Assumptions\n\nMade by SprintForge when nobody was available to answer.\n\n';
  }
  await writeFile(path, `${existing}- [${project.now().toISOString()}] ${agent} ${id}: ${text}\n`);
}
