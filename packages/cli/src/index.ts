/**
 * @sprintforge/cli
 *
 * Phase 1 only handles --version and --help. Commands (start, status, resume,
 * sprint, change, ...) arrive in build-plan Phase 5 with Commander.
 */
export const packageName = '@sprintforge/cli';
export const binName = 'sprintforge';

export interface CliResult {
  exitCode: number;
  stdout: string;
  stderr: string;
}

export const helpText = `Usage: ${binName} [options]

SprintForge: a multi-agent Agile delivery harness for Claude.

Options:
  -v, --version  Print the version
  -h, --help     Print this help

Commands are not implemented yet (build-plan Phase 5).`;

export function runCli(argv: readonly string[], version: string): CliResult {
  const [first] = argv;

  if (first === undefined || first === '-h' || first === '--help') {
    return { exitCode: 0, stdout: helpText, stderr: '' };
  }
  if (first === '-v' || first === '--version') {
    return { exitCode: 0, stdout: version, stderr: '' };
  }
  return {
    exitCode: 1,
    stdout: '',
    stderr: `${binName}: unknown command or option "${first}". Run "${binName} --help".`,
  };
}
