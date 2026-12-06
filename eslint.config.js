// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require("eslint-config-expo/flat");

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ["dist/*"],
  },
  {
    files: ['components/map/MapCanvas.tsx'],
    rules: {
      '@typescript-eslint/no-require-imports': ['warn', { allow: ['^\\./MapCanvas\\.(web|native)$'] }],
    },
  }
]);
