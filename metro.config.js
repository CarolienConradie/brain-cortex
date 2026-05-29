const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const config = getDefaultConfig(__dirname);

// Metro 0.83 (SDK 54) has unstable_enablePackageExports=true and empty conditionNames.
// This makes `require('@firebase/app')` resolve to dist/index.cjs.js ("require" condition)
// while `import from '@firebase/app'` resolves to dist/esm/index.esm2017.js ("default").
// Two separate files = two separate module instances = separate component registries.
// @firebase/auth calls registerAuth using one instance; initializeAuth uses the other,
// so "Component auth has not been registered yet" is thrown.
//
// Fix: always resolve @firebase/app to the same browser/ESM bundle so both callers
// share a single module instance and a single component registry.
const originalResolveRequest = config.resolver.resolveRequest;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === '@firebase/app') {
    return {
      filePath: path.join(__dirname, 'node_modules/@firebase/app/dist/esm/index.esm2017.js'),
      type: 'sourceFile',
    };
  }
  if (originalResolveRequest) {
    return originalResolveRequest(context, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
