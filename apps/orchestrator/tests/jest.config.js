export default {
  rootDir: "..",
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.js"],
  transform: {},
  verbose: true,
  forceExit: true,
  detectOpenHandles: true,
  testTimeout: 15000,
  transformIgnorePatterns: [],
  modulePaths: ["<rootDir>/src"],
};
