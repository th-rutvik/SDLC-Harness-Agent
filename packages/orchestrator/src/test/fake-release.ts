import type { ScriptedTurn } from '../runner/scripted-runner.js';

/** Scripted release-manager: v1.0.0 for a release, v1.0.1 for a hotfix. */
export function releaseManager(prompt: string): ScriptedTurn {
  const version = prompt.includes('(mode: hotfix)') ? '1.0.1' : '1.0.0';
  return {
    files: { [`.forge/release/RELEASE_NOTES-${version}.md`]: `# v${version}\n` },
    result: {
      agent: 'release-manager',
      status: 'done',
      summary: 'Done.',
      artifacts: [],
      questions: [],
      assumptions: [],
      data: { version, previousTag: null, checklist: { security: 'pass', regression: 'pass' } },
    },
  };
}

/** A blocked result with one blocking question. */
export const blockedResult = (agent: string) => ({
  agent,
  status: 'blocked',
  summary: 'Need answers.',
  artifacts: [],
  questions: [
    { id: 'Q1', question: 'Who are the users?', options: ['Families', 'Teams'], blocking: true },
  ],
  assumptions: [],
  data: {},
});
