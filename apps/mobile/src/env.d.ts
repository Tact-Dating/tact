/** Expo puts these values into the app when it is built. */
declare const process: {
  readonly env: {
    readonly EXPO_PUBLIC_SERVER_URL?: string
    /** The number of the app in the App Store. It is there before the first release. */
    readonly EXPO_PUBLIC_APP_STORE_ID?: string
    /**
     * "yes" keeps the "Test" buttons in a build without the bundler. Ask for it in
     * each file, next to the `require`: only then does a real release drop the code.
     */
    readonly EXPO_PUBLIC_TEST_TOOLS?: string
    /** "yes" once Apple and Google let the app notify. See the README. */
    readonly EXPO_PUBLIC_NOTIFICATIONS?: string
    /** Like "https://example.com", once the landing page is online. Invitations lead there. */
    readonly EXPO_PUBLIC_SITE_ADDRESS?: string
    readonly EXPO_PUBLIC_GOOGLE_CLIENT_ID?: string
    readonly EXPO_PUBLIC_APPLE_SERVICES_ID?: string
  }
}
