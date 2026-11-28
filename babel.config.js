module.exports = function (api) {
  api.cache(true);
  return {
    presets: [
      // unstable_transformImportMeta: maplibre-gl v6 (used by the mapcn web
      // map) is ESM and reads `import.meta.url`, which Metro's script bundles
      // cannot parse. mapcn then sets the MapLibre worker URL explicitly.
      ['babel-preset-expo', { unstable_transformImportMeta: true }],
    ],
    plugins: ['react-native-reanimated/plugin'],
  };
};
