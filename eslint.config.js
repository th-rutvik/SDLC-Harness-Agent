// @ts-check
import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import prettier from 'eslint-config-prettier/flat';
import reactHooks from 'eslint-plugin-react-hooks';
import sonarjs from 'eslint-plugin-sonarjs';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * Quality thresholds from PROJECT_BRIEF.md §16. The harness holds itself to
 * the same limits it enforces on the projects it builds.
 */
const QUALITY = {
  cognitiveComplexity: 15,
  cyclomaticComplexity: 10,
  maxFileLines: 300,
};

export default defineConfig(
  globalIgnores([
    '**/dist/**',
    '**/coverage/**',
    '**/.turbo/**',
    '**/node_modules/**',
    '**/*.gen.ts',
    'tests/fixtures/**',
    // Stack-pack templates are linted inside the projects they scaffold, with their own deps.
    'stack-packs/**',
  ]),

  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  tseslint.configs.stylisticTypeChecked,
  sonarjs.configs.recommended,

  {
    languageOptions: {
      ecmaVersion: 2023,
      sourceType: 'module',
      globals: { ...globals.node },
      parserOptions: {
        projectService: {
          // Build config files sit outside each package's `src` project.
          allowDefaultProject: ['packages/*/tsup.config.ts'],
        },
        tsconfigRootDir: import.meta.dirname,
      },
    },
    linterOptions: {
      reportUnusedDisableDirectives: 'error',
    },
    rules: {
      'sonarjs/cognitive-complexity': ['error', QUALITY.cognitiveComplexity],
      complexity: ['error', QUALITY.cyclomaticComplexity],
      'max-lines': [
        'error',
        { max: QUALITY.maxFileLines, skipBlankLines: true, skipComments: true },
      ],
      'no-console': ['error', { allow: ['warn', 'error'] }],
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // sonarjs/todo-tag fires on planned-work markers; we track those in tickets instead.
      'sonarjs/todo-tag': 'off',
    },
  },

  // The CLI and hook scripts write to stdout on purpose.
  {
    files: [
      'packages/cli/src/**/*.ts',
      'packages/*/src/bin.ts',
      'hooks/**/*.ts',
      'scripts/**/*.ts',
    ],
    rules: { 'no-console': 'off' },
  },

  // Dashboard: browser globals and React hooks rules.
  {
    files: ['packages/dashboard/**/*.{ts,tsx}'],
    languageOptions: { globals: { ...globals.browser } },
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },

  // Tests may be longer and use looser patterns.
  {
    files: ['**/*.test.{ts,tsx}'],
    rules: {
      'max-lines': 'off',
      'sonarjs/no-duplicate-string': 'off',
      'sonarjs/os-command': 'off',
      'sonarjs/no-os-command-from-path': 'off',
    },
  },

  // Plain JS config files are not part of any tsconfig project.
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [tseslint.configs.disableTypeChecked],
  },

  prettier,
);
