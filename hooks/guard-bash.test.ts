import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { checkCommand, findEnvFileReference, isForcePushToProtected } from './guard-bash.ts';

const blocked = (command: string) => !checkCommand(command).allowed;

describe('guard-bash: deleting root or home', () => {
  it.each([
    'rm -rf /',
    'rm -rf /*',
    'rm -fr ~',
    'rm -rf ~/',
    'rm -r -f $HOME',
    'sudo rm -rf ${HOME}/',
    'cd /tmp && rm -rf / ',
    'rm --recursive --force /',
    'rm -rf --no-preserve-root /',
  ])('blocks %j', (command) => {
    expect(blocked(command)).toBe(true);
  });

  it.each(['rm -rf ./dist', 'rm -rf /tmp/build', 'rm -rf ~/project/node_modules', 'rm file.txt'])(
    'allows %j',
    (command) => {
      expect(blocked(command)).toBe(false);
    },
  );
});

describe('guard-bash: force-push', () => {
  it.each([
    'git push --force origin main',
    'git push -f origin master',
    'git push --force-with-lease origin main',
    'git push origin +main',
    'git push origin +HEAD:main',
    'git push origin +feat/x:refs/heads/main',
    'git push --force',
    'git push -f origin',
    'git add . && git push --force origin main',
  ])('blocks %j', (command) => {
    expect(blocked(command)).toBe(true);
    expect(checkCommand(command).rule).toBe('force-push-protected');
  });

  it.each([
    'git push origin main',
    'git push -u origin feat/BE-012-create-order',
    'git push --force-with-lease origin feat/BE-012-create-order',
    'git push origin +feat/x',
    'git push origin main +feat/x',
  ])('allows %j', (command) => {
    expect(blocked(command)).toBe(false);
  });

  it('ignores commands that are not git push', () => {
    expect(isForcePushToProtected('git commit -m "push --force main"')).toBe(false);
  });
});

describe('guard-bash: production deploys and publishing', () => {
  it.each([
    'vercel deploy --prod',
    'npx vercel --prod --yes',
    'netlify deploy --dir=dist --prod',
    'terraform apply -var-file=prod.tfvars',
    'terraform destroy -auto-approve infra/prod',
    'kubectl --context=prod-eu apply -f k8s/',
    'helm upgrade api ./chart --kube-context prod',
    'npm publish',
    'pnpm publish --access public',
    'pnpm changeset publish',
  ])('blocks %j', (command) => {
    expect(blocked(command)).toBe(true);
  });

  it.each([
    'vercel deploy',
    'netlify deploy --dir=dist',
    'terraform plan -var-file=prod.tfvars',
    'terraform apply -var-file=preview.tfvars',
    'kubectl --context=kind-local apply -f k8s/',
    'pnpm changeset',
    'npm pack',
  ])('allows %j', (command) => {
    expect(blocked(command)).toBe(false);
  });
});

describe('guard-bash: .env secrets', () => {
  it.each([
    'cat .env',
    'cat ./.env',
    'less apps/api/.env.local',
    'grep KEY .env.production',
    'source .env',
    '. .env',
    'head -n 5 "config/.env"',
    'cp .env.example .env',
  ])('blocks %j', (command) => {
    expect(blocked(command)).toBe(true);
    expect(checkCommand(command).rule).toBe('env-secrets');
  });

  it.each([
    'cat .env.example',
    'cp .env.example .env.sample',
    'cat .envrc.example',
    'node -e "console.log(process.env.HOME)"',
    'grep -r "ANTHROPIC_API_KEY" .env.template',
  ])('allows %j', (command) => {
    expect(blocked(command)).toBe(false);
  });

  it('reports which file was referenced', () => {
    expect(findEnvFileReference('cat apps/web/.env.local')).toBe('.env.local');
  });
});

describe('guard-bash: running as a hook', () => {
  const script = fileURLToPath(new URL('./guard-bash.ts', import.meta.url));
  const run = (input: unknown) =>
    spawnSync(process.execPath, [script], { input: JSON.stringify(input), encoding: 'utf8' });

  it('exits 2 with a reason on stderr when a command is blocked', () => {
    const result = run({ tool_name: 'Bash', tool_input: { command: 'rm -rf /' } });
    expect(result.status).toBe(2);
    expect(result.stderr).toContain('guard-bash:rm-root');
  });

  it('exits 0 when a command is allowed', () => {
    const result = run({ tool_name: 'Bash', tool_input: { command: 'pnpm test' } });
    expect(result.status).toBe(0);
    expect(result.stderr).toBe('');
  });

  it('exits 0 on empty input', () => {
    expect(spawnSync(process.execPath, [script], { input: '', encoding: 'utf8' }).status).toBe(0);
  });
});
