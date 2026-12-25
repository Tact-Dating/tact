/**
 * Google shows its map only to an app with a key, and an app without one would crash as soon
 * as it opens the map. So the app looks for the same setting, see src/places/hasMap.ts.
 * iPhones have Apple's map, which needs none.
 */
module.exports = (config) => {
  const apiKey = process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY
  if (!apiKey) return config
  const { android } = config
  config.android = { ...android, config: { ...android?.config, googleMaps: { apiKey } } }
  return config
}
