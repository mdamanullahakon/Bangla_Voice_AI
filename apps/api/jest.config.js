export default {
  rootDir: ".",
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.js"],
  transform: {},
  verbose: true,
  forceExit: true,
  detectOpenHandles: true,
  testTimeout: 30000,
  transformIgnorePatterns: [],
  modulePaths: ["<rootDir>/src"],
  moduleNameMapper: {
    "^(\\.{1,2}/.*)\\.js$": "$1"
  }
};
