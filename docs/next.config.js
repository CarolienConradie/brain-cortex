const withNextra = require('nextra')({
  theme: 'nextra-theme-docs',
  themeConfig: './theme.config.tsx',
});

module.exports = withNextra({
  // Allow importing the app's real token/source files from ../src
  // so the docs can never drift from the running app.
  experimental: { externalDir: true },
});
