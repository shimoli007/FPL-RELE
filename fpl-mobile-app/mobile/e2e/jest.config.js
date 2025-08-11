/** @type {import('jest').Config} */
module.exports = {
  preset: '@testing-library/react-native',
  testEnvironment: './environment',
  testMatch: ['<rootDir>/**/*.e2e.{js,ts}'],
  testTimeout: 120000,
  maxWorkers: 1,
  globalSetup: './global-setup.js',
  globalTeardown: './global-teardown.js',
  setupFilesAfterEnv: ['<rootDir>/setup.js'],
  reporters: [
    'default',
    [
      'jest-junit',
      {
        outputDirectory: '<rootDir>/test-results',
        outputName: 'e2e-results.xml'
      }
    ]
  ],
  collectCoverage: false, // E2E tests don't need coverage
  verbose: true
};