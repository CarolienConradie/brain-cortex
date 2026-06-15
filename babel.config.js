module.exports = function (api) {
  api.cache(true);
  return {
    // `unstable_transformImportMeta` lets the bundler handle `import.meta`
    // (Zustand v5's ESM build uses `import.meta.env`). Without it, the web dev
    // bundle ships `import.meta` in a classic <script> and the browser throws
    // "Cannot use 'import.meta' outside a module" → blank page. Becomes the
    // default in SDK 56; safe to remove then.
    presets: [['babel-preset-expo', { unstable_transformImportMeta: true }]],
  };
};
