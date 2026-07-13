/** Jest config — unit tests for the pure utils (no React Native env needed). */
module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/src'],
  testMatch: ['**/__tests__/**/*.test.ts'],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  transform: {
    '^.+\\.tsx?$': ['ts-jest', { tsconfig: 'tsconfig.jest.json' }],
  },
  // @sentry/react-native ships ESM that ts-jest won't transform. The real
  // module isn't needed in unit tests — swap it for a stub.
  moduleNameMapper: {
    '^@sentry/react-native$': '<rootDir>/src/services/__mocks__/sentry-native.ts',
  },
};
