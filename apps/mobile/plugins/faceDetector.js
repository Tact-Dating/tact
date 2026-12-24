const { withBuildProperties } = require("expo-build-properties")

/**
 * Google's ML Kit finds its own parts by name while the app runs. Making the Android
 * app smaller takes them out or renames them, and the face check then closes the app.
 */
const KEEP = `
-keep class * implements com.google.firebase.components.ComponentRegistrar { <init>(); }
-keep class com.google.firebase.components.** { *; }
-keep class com.google.mlkit.** { *; }
-keep class com.google.android.gms.internal.mlkit_** { *; }
`

module.exports = (config) => withBuildProperties(config, { android: { extraProguardRules: KEEP } })
