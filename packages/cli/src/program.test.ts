import { execFileSync } from 'node:child_process';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { HeadlessInteraction } from '@sprintforge/orchestrator';
import { fakeTeam } from '@sprintforge/orchestrator/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { modelAccessProblem } from './environment.js';
import { serve } from './serve-command.js';
import { createProgram, defaultDeps } from './program.js';

const pluginDir = fileURLToPath(new URL('../../../', import.meta.url));
const exampleDoc = join(pluginDir, 'examples', 'online-store-prd.pdf');

let root: string;
let out: string[];
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'forge-cli-'));
  out = [];
  process.exitCode = undefined;
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
  process.exitCode = undefined;
});

const deps = () =>
  defaultDeps({
    makeRunner: () => fakeTeam(),
    pluginDir: () => pluginDir,
    out: (line) => out.push(line),
    now: () => new Date('2026-12-03T10:00:00Z'),
  });

function cli(overrides: Partial<Parameters<typeof defaultDeps>[0]> = {}) {
  const program = createProgram(
    defaultDeps({
      makeRunner: () => fakeTeam(),
      makeInteraction: (headless) => new HeadlessInteraction({ approveGates: headless }),
      checkModelAccess: () => null,
      pluginDir: () => pluginDir,
      out: (line) => out.push(line),
      now: () => new Date('2026-12-03T10:00:00Z'),
      throwOnExit: true,
      ...overrides,
    }),
  );
  program.configureOutput({ writeOut: (s) => out.push(s), writeErr: (s) => out.push(s) });
  return (...args: string[]) =>
    program.parseAsync(['node', 'sprintforge', '--project', root, ...args]);
}

describe('sprintforge CLI', () => {
  it('prints its version', async () => {
    await expect(cli()('--version')).rejects.toMatchObject({ code: 'commander.version' });
    expect(out.join('')).toContain('0.0.0');
  });

  it('refuses to start without model access (never a claude.ai login)', async () => {
    const run = cli({ checkModelAccess: () => modelAccessProblem({}) });
    await expect(run('start', '--idea', 'x')).rejects.toThrow(/ANTHROPIC_API_KEY/);
    expect(modelAccessProblem({ ANTHROPIC_API_KEY: 'sk-test' })).toBeNull();
    expect(modelAccessProblem({ CLAUDE_CODE_USE_BEDROCK: '1' })).toBeNull();
  });

  it('Phase 5 done-when: start --doc <pdf> --mode checkpoint --yes reaches G4 (roadmap approved)', async () => {
    await cli()(
      'start',
      '--doc',
      exampleDoc,
      '--mode',
      'checkpoint',
      '--yes',
      '--until',
      'roadmap',
    );
    expect(out.join('\n')).toMatch(/Roadmap approved\. Ready for sprint 0/);

    out = [];
    await cli()('status');
    expect(out[0]).toMatch(/^State: SPRINT › PLANNING\s+Mode: checkpoint/);
    expect(out[2]).toMatch(/^Spent: \$0\.08 of \$50 \(ok\)/);
  }, 60_000);

  it('supervised without --yes pauses at G1; approve + resume continues', async () => {
    await cli()('start', '--doc', exampleDoc, '--mode', 'supervised', '--until', 'roadmap');
    expect(out.join('\n')).toMatch(/Waiting for approval at G1/);

    await cli()('approve');
    expect(out.join('\n')).toMatch(/Approved G1\. Next: STACK_PROPOSAL/);

    await cli()('mode', 'autopilot');
    await cli()('resume', '--until', 'roadmap');
    expect(out.join('\n')).toMatch(/Roadmap approved/);
  }, 60_000);

  it('logs intake defaults as assumptions', async () => {
    await cli()('start', '--idea', 'A habit tracker', '--yes');
    const assumptions = await readFile(join(root, '.forge/ASSUMPTIONS.md'), 'utf8');
    expect(assumptions).toMatch(/orchestrator intake: delivery mode not given → supervised/);
  }, 60_000);

  it('sets the budget', async () => {
    await cli()('start', '--doc', exampleDoc, '--mode', 'supervised');
    await cli()('budget', '75');
    expect(out.at(-1)).toMatch(/^Budget is now \$75\./);
  }, 60_000);

  it('parse converts documents into .forge/docs/source', async () => {
    await cli()('parse', join(pluginDir, 'examples', 'event-booking-kickoff.pptx'));
    expect(out[0]).toMatch(/event-booking-kickoff\.pptx\.md\s+\(pptx, jszip\+fast-xml-parser\)/);
    await access(join(root, '.forge/docs/source/manifest.json'));
  }, 60_000);

  it('change, decide, history and diff (Phase 7)', async () => {
    await cli()(
      'start',
      '--doc',
      exampleDoc,
      '--mode',
      'supervised',
      '--yes',
      '--until',
      'roadmap',
    );
    out = [];
    await cli()('change', 'Add a role-based admin area');
    expect(out).toEqual([
      'CR-001: proposed (MINOR)',
      'Decide with: sprintforge decide CR-001 <now|later|reject>',
    ]);

    out = [];
    await cli()('decide', 'CR-001', 'now');
    expect(out[0]).toBe('CR-001: approved (MINOR)');
    expect(out[1]).toMatch(/^Stale tickets: /);

    out = [];
    await cli()('history');
    const history = out.join('\n');
    expect(history).toMatch(/baseline {2}G1-2026-12-03/);
    expect(history).toMatch(/change {4}CR-001 approved \(MINOR\): Add a role-based admin area/);
    expect(history).toMatch(/CR-001 approved \(MINOR\)/);

    out = [];
    await cli()('diff', '.forge/docs/PRD.md', '1.0.0', '1.1.0');
    expect(out.join('\n')).toMatch(/^\+\| FR-002 \| Admin area \| Must \|$/m);
  }, 120_000);

  it('rollback restores a sprint tag on a new branch and records a CR', async () => {
    const git = (...args: string[]) => execFileSync('git', args, { cwd: root, encoding: 'utf8' });
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'test');
    git('config', 'user.email', 'test@example.invalid');
    await writeFile(join(root, 'app.ts'), 'v1\n');
    git('add', '.');
    git('commit', '-qm', 'sprint 1');
    git('tag', 'sprint-1-end');
    await writeFile(join(root, 'app.ts'), 'v2\n');
    git('commit', '-qam', 'sprint 2');

    await cli()('rollback', 'sprint-1-end', '--reason', 'Sprint 2 broke checkout');

    expect(out[0]).toBe('CR-001: restored sprint-1-end on branch rollback/sprint-1-end-2026-12-03');
    expect(git('show', 'rollback/sprint-1-end-2026-12-03:app.ts')).toBe('v1\n');
    expect(git('branch', '--show-current').trim()).toBe('main');
  });

  it('hotfix needs a released project', async () => {
    await cli()('start', '--doc', exampleDoc, '--mode', 'supervised');
    await expect(cli()('hotfix', 'Checkout is broken')).rejects.toThrow(/released project/);
  }, 120_000);

  it('serve starts the API on loopback and refuses other hosts without a token', async () => {
    await expect(serve(deps(), root, { port: 0, host: '0.0.0.0' })).rejects.toThrow(
      /without a token/,
    );
    const { app, url } = await serve(deps(), root, { port: 0, host: '127.0.0.1' });
    try {
      const res = await fetch(`${url}/api/status`);
      expect(await res.json()).toMatchObject({ project: false, running: false });
    } finally {
      await app.close();
    }
  });

  it('rejects an invalid mode', async () => {
    await expect(cli()('start', '--idea', 'x', '--mode', 'yolo')).rejects.toMatchObject({
      code: 'commander.invalidArgument',
    });
  });
});
