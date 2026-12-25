const withNotifications = require("expo-notifications/app.plugin.js").default

/**
 * Apple allows notifications only with a paid membership, and without one even a build for
 * your own phone fails when it asks for them. Google needs the file of a Firebase project.
 * So both stay out until EXPO_PUBLIC_NOTIFICATIONS is "yes".
 */
module.exports = (config) => {
  const notifies = process.env.EXPO_PUBLIC_NOTIFICATIONS === "yes"
  const googleServicesFile = process.env.TACT_GOOGLE_SERVICES_FILE
  if (notifies && googleServicesFile) config.android = { ...config.android, googleServicesFile }
  return withNotifications(config, {
    icon: "./assets/icon-notification.png",
    color: "#1C4A45",
    enableRemoteNotifications: notifies,
  })
}
