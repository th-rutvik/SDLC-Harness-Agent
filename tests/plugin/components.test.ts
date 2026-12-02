import { existsSync, readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { listDirs, listFiles, readMarkdown, repoPath } from './lib.js';

/** Slash commands from PROJECT_BRIEF.md §19. */
const COMMANDS = [
  'start',
  'status',
  'resume',
  'plan',
  'sprint',
  'review',
  'qa',
  'demo',
  'change',
  'history',
  'diff',
  'rollback',
  'hotfix',
  'trace',
  'mode',
  'mcp',
  'budget',
];

/** Templates from PROJECT_BRIEF.md §19, plus intake and config defaults. */
const TEMPLATES = [
  'PRD.template.md',
  'HLD.template.md',
  'ADR.template.md',
  'ticket.template.json',
  'change-request.template.md',
  'sprint-plan.template.md',
  'demo.template.md',
  'retro.template.md',
  'qa-report.template.md',
  'pr-review.template.md',
  'release-notes.template.md',
  'intake.example.json',
  'config.default.json',
];

/** Ticket fields from PROJECT_BRIEF.md §11. */
const TICKET_FIELDS = [
  'id',
  'type',
  'epic',
  'title',
  'description',
  'acceptanceCriteria',
  'linkedRequirements',
  'builtAgainst',
  'repo',
  'service',
  'assignee',
  'storyPoints',
  'actualEffort',
  'priority',
  'sprint',
  'dependsOn',
  'status',
  'branch',
  'worktree',
  'prUrl',
  'changeRequest',
  'history',
];

describe('commands', () => {
  it('provides every /forge:* command from §19', () => {
    const names = listFiles(repoPath('commands'), '.md').map((f) => f.replace(/\.md$/, ''));
    expect(names.toSorted((a, b) => a.localeCompare(b))).toEqual(
      COMMANDS.toSorted((a, b) => a.localeCompare(b)),
    );
  });

  it.each(COMMANDS)('/forge:%s has a description and a matching heading', (cmd) => {
    const { frontmatter, body } = readMarkdown(repoPath('commands', `${cmd}.md`));
    expect(String(frontmatter.description).length).toBeGreaterThan(20);
    expect(body).toMatch(new RegExp(`# /forge:${cmd}`));
  });
});

describe('skills', () => {
  const dirs = listDirs(repoPath('skills'));

  it.each(dirs)('skill %s has SKILL.md with a matching name and a description', (dir) => {
    const path = repoPath('skills', dir, 'SKILL.md');
    expect(existsSync(path)).toBe(true);
    const { frontmatter, body } = readMarkdown(path);
    expect(frontmatter.name).toBe(dir);
    expect(String(frontmatter.description).length).toBeGreaterThan(30);
    expect(body.trim().length).toBeGreaterThan(200);
  });
});

describe('templates', () => {
  it.each(TEMPLATES)('%s exists', (file) => {
    expect(existsSync(repoPath('templates', file))).toBe(true);
  });

  it('ticket template has every §11 field', () => {
    const ticket = JSON.parse(
      readFileSync(repoPath('templates', 'ticket.template.json'), 'utf8'),
    ) as object;
    expect(Object.keys(ticket).toSorted((a, b) => a.localeCompare(b))).toEqual(
      TICKET_FIELDS.toSorted((a, b) => a.localeCompare(b)),
    );
  });

  it('every template referenced from commands, agents and skills exists', () => {
    const sources = [
      ...listFiles(repoPath('commands'), '.md').map((f) => repoPath('commands', f)),
      ...listFiles(repoPath('agents'), '.md').map((f) => repoPath('agents', f)),
      ...listDirs(repoPath('skills')).map((d) => repoPath('skills', d, 'SKILL.md')),
    ];
    const referenced = new Set<string>();
    for (const file of sources) {
      for (const m of readFileSync(file, 'utf8').matchAll(/templates\/([\w.-]+\.(?:md|json))/g)) {
        if (m[1]) referenced.add(m[1]);
      }
    }
    expect(referenced.size).toBeGreaterThan(5);
    for (const name of referenced) {
      expect(existsSync(repoPath('templates', name)), `missing templates/${name}`).toBe(true);
    }
  });
});

describe('examples', () => {
  it.each([
    'online-store-prd.pdf',
    'admin-dashboard-brief.docx',
    'team-wiki-brief.md',
    'ideas/todo-app.md',
    'ideas/habit-tracker.md',
  ])('%s exists', (file) => {
    expect(existsSync(repoPath('examples', file))).toBe(true);
  });
});
