/** @type {import('jest').Config} */
module.exports = {
  testEnvironment: "node",
  roots: ["<rootDir>/tests"],
  testMatch: ["**/*.test.ts"],
  transform: {
    "^.+\.ts$": ["ts-jest", { diagnostics: false, tsconfig: { module: "commonjs", esModuleInterop: true, target: "es2022", moduleResolution: "node" } }],
  },
  moduleNameMapper: {
    // "server-only" throws outside Next's react-server build, so tests get an empty module instead.
    "^server-only$": "<rootDir>/tests/stubs/empty.ts",
    "^@/(.*)$": "<rootDir>/src/$1",
    // marked ships ESM only; Jest needs its UMD build.
    "^marked$": "<rootDir>/node_modules/marked/lib/marked.umd.js",
  },
  testTimeout: 60000,
};
