import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['assets/', 'table/vendor/', 'node_modules/', 'playwright-report/', 'test-results/'] },
  js.configs.recommended,
  { rules: { eqeqeq: 'error', 'no-var': 'error', 'prefer-const': 'error', 'no-eval': 'error', 'no-implied-eval': 'error', 'no-restricted-properties': ['error', { property: 'innerHTML', message: 'Build elements with h(), so that text is never parsed as HTML.' }] } },
  { files: ['table/js/**'], languageOptions: { globals: globals.browser } },
  { files: ['js/**'], languageOptions: { globals: { ...globals.browser, L: 'readonly' } } },
  { files: ['tests/**', 'tools/**', '*.mjs'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
