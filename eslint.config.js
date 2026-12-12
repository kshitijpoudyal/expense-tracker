// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");
const globals = require("globals");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    // Build scripts run in Node.
    files: ["scripts/**/*.js", "scripts/**/*.mjs"],
    languageOptions: { globals: globals.node },
  },
]);
