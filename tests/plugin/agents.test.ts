import { describe, expect, it } from 'vitest';

import {
  listFiles,
  pluginSkillNames,
  readMarkdown,
  repoPath,
  stringList,
  toolList,
} from './lib.js';

/** The specialist roster from PROJECT_BRIEF.md §8 (the orchestrator is the main session). */
const ROSTER = [
  'document-analyst',
  'product-manager',
  'codebase-analyst',
  'solution-architect',
  'database-designer',
  'ui-ux-designer',
  'scrum-master',
  'change-manager',
  'backend-developer',
  'frontend-developer',
  'devops-engineer',
  'code-reviewer',
  'qa-engineer',
  'security-reviewer',
  'release-manager',
  'tech-writer',
];

/** §2.5: reviewer and security agents cannot edit files. */
const READ_ONLY = ['code-reviewer', 'security-reviewer'];
/** D-011: parallel builders run in their own git worktree. */
const WORKTREE = ['backend-developer', 'frontend-developer'];
/** §18: strongest model for architect, reviewer and security. */
const STRONGEST = ['solution-architect', 'code-reviewer', 'security-reviewer'];

const MODELS = new Set(['opus', 'sonnet', 'haiku', 'fable', 'inherit']);
const agentFiles = listFiles(repoPath('agents'), '.md');
const agents = agentFiles.map((file) => ({
  file,
  name: file.replace(/\.md$/, ''),
  ...readMarkdown(repoPath('agents', file)),
}));

describe('agents: roster', () => {
  it('defines exactly the §8 specialist roster', () => {
    expect(agents.map((a) => a.name).toSorted((a, b) => a.localeCompare(b))).toEqual(
      ROSTER.toSorted((a, b) => a.localeCompare(b)),
    );
  });
});

describe.each(agents)('agent $name', ({ name, frontmatter, body }) => {
  const tools = toolList(frontmatter.tools);
  const disallowed = toolList(frontmatter.disallowedTools);
  const skills = stringList(frontmatter.skills);

  it('has a matching name, a description and a known model', () => {
    expect(frontmatter.name).toBe(name);
    expect(String(frontmatter.description)).toMatch(/SprintForge/);
    expect(MODELS.has(String(frontmatter.model))).toBe(true);
  });

  it('cannot start other agents (only the Orchestrator delegates)', () => {
    expect(tools).not.toContain('Agent');
    expect(disallowed).toContain('Agent');
  });

  it('uses no frontmatter that plugin agents ignore', () => {
    for (const key of ['hooks', 'mcpServers', 'permissionMode']) {
      expect(frontmatter).not.toHaveProperty(key);
    }
  });

  it('preloads only skills that exist, and loads them explicitly', () => {
    const known = pluginSkillNames();
    expect(skills).toContain('forge:agent-result-contract');
    for (const skill of skills) {
      expect(known.has(skill), `${name} references missing skill ${skill}`).toBe(true);
      expect(body, `${name} body should load ${skill}`).toContain(skill);
    }
    expect(tools).toContain('Skill');
  });

  it('documents its result data and definition of done', () => {
    expect(body).toMatch(/## Result `data`/);
    expect(body).toMatch(/## Definition of done/);
  });

  it.runIf(READ_ONLY.includes(name))('cannot edit or write files', () => {
    for (const tool of ['Edit', 'Write', 'NotebookEdit']) {
      expect(tools).not.toContain(tool);
      expect(disallowed).toContain(tool);
    }
  });

  it.runIf(WORKTREE.includes(name))('runs in its own git worktree', () => {
    expect(frontmatter.isolation).toBe('worktree');
  });

  it.runIf(STRONGEST.includes(name))('uses the strongest model', () => {
    expect(frontmatter.model).toBe('opus');
  });
});
