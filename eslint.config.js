// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    rules: {
      // French copy is full of apostrophes; React Native <Text> renders no HTML entities
      'react/no-unescaped-entities': 'off',
    },
  },
  {
    ignores: ['dist/*', 'supabase/functions/*', 'local-db/*.sqlite', '.expo/*'],
  },
]);
