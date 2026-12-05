// Adds to app.json what depends on the build environment.
// GOOGLE_MAPS_ANDROID_API_KEY: "Maps SDK for Android" key, needed by the native
// map on Android (iOS uses Apple Maps). Set it with `eas env:create`.
module.exports = ({ config }) => {
  const mapsKey = process.env.GOOGLE_MAPS_ANDROID_API_KEY;
  return {
    ...config,
    android: {
      ...config.android,
      ...(mapsKey ? { config: { ...config.android?.config, googleMaps: { apiKey: mapsKey } } } : {}),
    },
    extra: { ...config.extra, hasAndroidMapsKey: !!mapsKey },
  };
};
