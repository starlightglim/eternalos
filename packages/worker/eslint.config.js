import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';

export default defineConfig([
  globalIgnores(['dist', '.wrangler', '.coverage', '.ralph', 'test']),
  {
    files: ['src/**/*.ts'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
    ],
    languageOptions: {
      ecmaVersion: 2022,
      globals: {
        ...globals.serviceworker,
      },
    },
    rules: {
      // Security sanitizers intentionally match C0 control characters (\x00-\x1f).
      'no-control-regex': 'off',
      // Keep bug-catching rules (no-debugger, no-dupe-keys, no-unreachable,
      // no-constant-binary-expression, etc.) enabled while avoiding churn from
      // pre-existing style/typing patterns across the worker codebase.
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-useless-escape': 'off',
      'prefer-const': 'off',
    },
  },
]);
