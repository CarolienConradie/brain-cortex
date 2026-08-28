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
    // AsyncStorage has no native backing in a plain Node run and throws on the
    // first write, which put every persisted store out of reach of the suite.
    '^@react-native-async-storage/async-storage$':
      '<rootDir>/src/store/__mocks__/async-storage.ts',
  },
};
