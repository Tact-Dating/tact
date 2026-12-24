const { withEntitlementsPlist } = require("expo/config-plugins")

/**
 * expo-apple-authentication always asks for Apple's sign-in. Apple allows that only
 * with a paid membership, and without one even a build for your own phone fails. So
 * it stays out until `ios.usesAppleSignIn` is set in app.json.
 */
module.exports = (config) =>
  withEntitlementsPlist(config, (config) => {
    if (!config.ios?.usesAppleSignIn) {
      delete config.modResults["com.apple.developer.applesignin"]
    }
    return config
  })
