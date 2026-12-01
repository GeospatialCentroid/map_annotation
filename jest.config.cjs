/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: 'jest-environment-jsdom',
  transform: {
    '^.+\\.[jt]sx?$': 'babel-jest',
  },
  moduleNameMapper: {
    // Stub CSS imports
    '\\.(css|less|scss)$': '<rootDir>/__mocks__/style_mock.cjs',
    // Stub Leaflet (browser-only globals not available in jsdom)
    '^leaflet$': '<rootDir>/__mocks__/leaflet_mock.cjs',
    // Stub config.js (uses import.meta.env which Babel cannot transform)
    '^../config\\.js$': '<rootDir>/__mocks__/src/config.js',
    '^../../src/config\\.js$': '<rootDir>/__mocks__/src/config.js',
    '^.*/src/config\\.js$': '<rootDir>/__mocks__/src/config.js',
  },
  testMatch: ['**/tests/**/*.test.[jt]s?(x)'],
  collectCoverageFrom: [
    'src/**/*.{js,jsx}',
    '!src/main.jsx',
  ],
  // Transform @iiif/parser (ESM package) through babel
  transformIgnorePatterns: [
    '/node_modules/(?!(@iiif)/)',
  ],
};
