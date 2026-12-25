/** Expo puts these values into the app when it is built. */
declare const process: {
  readonly env: {
    readonly EXPO_PUBLIC_SERVER_URL?: string
    /**
     * "yes" keeps the "Test" buttons in a build without the bundler. Ask for it in
     * each file, next to the `require`: only then does a real release drop the code.
     */
    readonly EXPO_PUBLIC_TEST_TOOLS?: string
    /** "yes" once Apple and Google let the app notify. See the README. */
    readonly EXPO_PUBLIC_NOTIFICATIONS?: string
    readonly EXPO_PUBLIC_GOOGLE_CLIENT_ID?: string
    readonly EXPO_PUBLIC_APPLE_SERVICES_ID?: string
  }
}
