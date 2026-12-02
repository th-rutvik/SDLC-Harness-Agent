import { describe, expect, it } from 'vitest';

import { binName, helpText, packageName, runCli } from './index.js';

describe('@sprintforge/cli', () => {
  it('uses the sprintforge binary name, never forge or sf', () => {
    expect(packageName).toBe('@sprintforge/cli');
    expect(binName).toBe('sprintforge');
  });

  it('prints help with no arguments', () => {
    expect(runCli([], '1.2.3')).toEqual({ exitCode: 0, stdout: helpText, stderr: '' });
  });

  it.each(['-h', '--help'])('prints help for %s', (flag) => {
    expect(runCli([flag], '1.2.3').stdout).toBe(helpText);
  });

  it.each(['-v', '--version'])('prints the version for %s', (flag) => {
    expect(runCli([flag], '1.2.3')).toEqual({ exitCode: 0, stdout: '1.2.3', stderr: '' });
  });

  it('fails with a helpful message on unknown input', () => {
    const result = runCli(['deploy'], '1.2.3');
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain('unknown command or option "deploy"');
  });
});
