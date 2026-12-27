const { withInfoPlist } = require("expo/config-plugins")

/**
 * expo-task-manager asks iPhones to wake the app now and then, too. Tact only goes on with the
 * location, and Apple refuses apps that ask for more than they use.
 */
module.exports = (config) =>
  withInfoPlist(config, (config) => {
    const modes = config.modResults.UIBackgroundModes ?? []
    config.modResults.UIBackgroundModes = modes.filter((mode) => mode !== "fetch")
    return config
  })
