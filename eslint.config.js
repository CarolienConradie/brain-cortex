// ESLint 9 flat config using Expo's shared preset. Intentionally minimal —
// Expo's config already covers React, React Native, and TypeScript with
// sensible defaults. Overrides here only for a small ergonomics tax we want
// to relax across the project.
const expoConfig = require('eslint-config-expo/flat');

module.exports = [
  ...expoConfig,
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      // Output of `npm run build:demo` (a minified bundle, not source).
      'dist-demo/**',
      'ios/**',
      'android/**',
      '.expo/**',
      'docs/**',
      'brain-cortex/**',
      // The analysis dir bundles a Python venv with vendored .js files.
      'analysis/**',
      // Metro/babel configs are CJS with `require`.
      'metro.config.js',
      'babel.config.js',
    ],
  },
  {
    rules: {
      // `require` in config files (metro, babel, this file) is normal.
      '@typescript-eslint/no-require-imports': 'off',
      // Unescaped apostrophes in JSX text are cosmetic. Warn so they're
      // visible in editors but don't fail CI while we clean incrementally.
      'react/no-unescaped-entities': 'warn',
    },
  },
];
