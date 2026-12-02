/**
 * PreToolUse hook for Bash (PROJECT_BRIEF.md §19 Hooks).
 *
 * Blocks dangerous commands: deleting the filesystem root or home folder,
 * force-pushing to main/master, production deploys, publishing packages, and
 * reading .env secrets. This is a guardrail, not a sandbox: it matches common
 * forms and errs on the side of blocking.
 */
import {
  BLOCK_EXIT_CODE,
  isMainModule,
  parseHookInput,
  readStdin,
  toolInputString,
} from './lib/io.ts';

export interface GuardResult {
  allowed: boolean;
  rule?: string;
  reason?: string;
}

interface PatternRule {
  id: string;
  pattern: RegExp;
  reason: string;
}

const SEGMENT_SEPARATOR = /&&|\|\||[;|\n]/;
const PROTECTED_BRANCHES = new Set(['main', 'master']);
const FORCE_FLAGS = /^(?:-f|--force|--force-with-lease(?:=.*)?|--force-if-includes)$/;
const SAFE_ENV_SUFFIXES = /\.(?:example|sample|template)$/;
const ENV_FILE_TOKEN = /(?:^|[\s'"=/<>(])(\.env(?:\.[\w.-]+)?)(?=$|[\s'")<>;|&])/g;

const ROOT_OR_HOME_TARGETS = new Set(
  ['/', '~', '$HOME', '${HOME}'].flatMap((base) => {
    const dir = base === '/' ? '/' : `${base}/`;
    return [base, dir, `${dir}*`];
  }),
);

const PATTERN_RULES: PatternRule[] = [
  {
    id: 'rm-no-preserve-root',
    pattern: /--no-preserve-root\b/,
    reason: 'Refusing rm --no-preserve-root.',
  },
  {
    id: 'prod-deploy-vercel',
    pattern: /\bvercel\b[^\n;&|]*\s--prod\b/,
    reason: 'Production deploys are out of scope (PROJECT_BRIEF.md §1 non-goals).',
  },
  {
    id: 'prod-deploy-netlify',
    pattern: /\bnetlify\s+deploy\b[^\n;&|]*\s--prod\b/,
    reason: 'Production deploys are out of scope (PROJECT_BRIEF.md §1 non-goals).',
  },
  {
    id: 'prod-deploy-terraform',
    pattern: /\bterraform\s+(?:apply|destroy)\b[^\n;&|]*\bprod/i,
    reason: 'Refusing terraform apply/destroy against a production target.',
  },
  {
    id: 'prod-deploy-k8s',
    pattern: /\b(?:kubectl|helm)\b[^\n;&|]*--(?:kube-)?context[=\s]\S*prod/i,
    reason: 'Refusing kubectl/helm against a production context.',
  },
  {
    id: 'publish',
    pattern: /\b(?:(?:npm|pnpm|yarn)\s+publish|changeset\s+publish)\b/,
    reason: 'Publishing packages is blocked until the release phase is approved by a person.',
  },
];

function checkPatterns(command: string): GuardResult | undefined {
  const hit = PATTERN_RULES.find((rule) => rule.pattern.test(command));
  return hit ? { allowed: false, rule: hit.id, reason: hit.reason } : undefined;
}

function refspecDestination(refspec: string): string {
  const withoutPlus = refspec.replace(/^\+/, '');
  const dest = withoutPlus.includes(':')
    ? withoutPlus.slice(withoutPlus.indexOf(':') + 1)
    : withoutPlus;
  return dest.replace(/^refs\/heads\//, '');
}

function unquote(token: string): string {
  return token.replace(/^['"]|['"]$/g, '');
}

/** Detects `rm` aimed at the filesystem root or the home folder. */
export function isRmOfRootOrHome(segment: string): boolean {
  const tokens = segment.trim().split(/\s+/);
  const rmIndex = tokens.indexOf('rm');
  if (rmIndex === -1) return false;
  return tokens
    .slice(rmIndex + 1)
    .filter((t) => !t.startsWith('-'))
    .some((t) => ROOT_OR_HOME_TARGETS.has(unquote(t)));
}

/** Detects a force push that targets main/master, or whose target is implicit. */
export function isForcePushToProtected(segment: string): boolean {
  const tokens = segment.trim().split(/\s+/);
  const pushIndex = tokens.findIndex((t, i) => t === 'push' && tokens[i - 1] === 'git');
  if (pushIndex === -1) return false;

  const args = tokens.slice(pushIndex + 1);
  const positional = args.filter((t) => !t.startsWith('-'));
  const refspecs = positional.slice(1); // first positional is the remote
  const forced = args.some((t) => FORCE_FLAGS.test(t)) || refspecs.some((r) => r.startsWith('+'));
  if (!forced) return false;

  const forcedRefspecs = args.some((t) => FORCE_FLAGS.test(t))
    ? refspecs
    : refspecs.filter((r) => r.startsWith('+'));
  if (forcedRefspecs.length === 0) return true; // implicit target could be main
  return forcedRefspecs.some((r) => PROTECTED_BRANCHES.has(refspecDestination(r)));
}

/** Returns the first .env-style secrets file the command references, if any. */
export function findEnvFileReference(command: string): string | undefined {
  for (const match of command.matchAll(ENV_FILE_TOKEN)) {
    const file = match[1];
    if (file !== undefined && !SAFE_ENV_SUFFIXES.test(file)) return file;
  }
  return undefined;
}

export function checkCommand(command: string): GuardResult {
  const patternHit = checkPatterns(command);
  if (patternHit) return patternHit;

  const segments = command.split(SEGMENT_SEPARATOR);
  if (segments.some(isRmOfRootOrHome)) {
    return {
      allowed: false,
      rule: 'rm-root',
      reason: 'Refusing to delete the filesystem root or the home folder.',
    };
  }

  if (segments.some(isForcePushToProtected)) {
    return {
      allowed: false,
      rule: 'force-push-protected',
      reason: 'Refusing to force-push to main/master (or with an implicit target branch).',
    };
  }

  const envFile = findEnvFileReference(command);
  if (envFile) {
    return {
      allowed: false,
      rule: 'env-secrets',
      reason: `Refusing to touch ${envFile}: secrets stay out of the agent's context. Use .env.example.`,
    };
  }

  return { allowed: true };
}

async function main(): Promise<void> {
  const input = parseHookInput(await readStdin());
  const command = toolInputString(input, 'command');
  if (command === undefined) return;

  const result = checkCommand(command);
  if (!result.allowed) {
    console.error(`[sprintforge guard-bash:${result.rule ?? 'unknown'}] ${result.reason ?? ''}`);
    process.exitCode = BLOCK_EXIT_CODE;
  }
}

if (isMainModule(import.meta.url)) {
  await main();
}
