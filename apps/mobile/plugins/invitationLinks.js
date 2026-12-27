const { withEntitlementsPlist } = require("expo/config-plugins")
const { SITE_ADDRESS } = require("../../../packages/api/src/site.ts")

const host = new URL(SITE_ADDRESS).host

/**
 * One for each language of the landing page. Android's patterns can't say "in any folder": theirs
 * give up at the first "/" that doesn't fit.
 */
const paths = ["/i/", "/en/i/", "/uk/i/", "/ru/i/", "/de/i/", "/es/i/"]

/**
 * Lets links to invitations open the app instead of the landing page, which names the app for
 * this. Apple allows it only with a paid membership, and without one even a build for your own
 * phone fails. So iPhones do it once `ios.usesAppleSignIn` is set in app.json. Until then the
 * button on the page opens the app.
 */
module.exports = (config) => {
  const invitations = {
    action: "VIEW",
    autoVerify: true,
    category: ["BROWSABLE", "DEFAULT"],
    data: paths.map((path) => ({ scheme: "https", host, path })),
  }
  const { intentFilters = [] } = config.android ?? {}
  const android = { ...config.android, intentFilters: [...intentFilters, invitations] }
  return withEntitlementsPlist({ ...config, android }, (config) => {
    if (config.ios?.usesAppleSignIn) {
      config.modResults["com.apple.developer.associated-domains"] = [`applinks:${host}`]
    }
    return config
  })
}
