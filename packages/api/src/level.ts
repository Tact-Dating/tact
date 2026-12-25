/**
 * Phones keep an app for months, so a new server has to go on talking to old ones. The app
 * sends its level with every call. It goes up with each store release that says or reads
 * something else than the release before, see "Before a release" in the README.
 */
export const APP_LEVEL = 1

/** To apps below this the server only answers `UPDATE_NEEDED`, and they ask for the update. */
export const OLDEST_LEVEL = 1

export const APP_LEVEL_HEADER = "tact-app-level"

/** "Upgrade Required". A status, because it must be readable whatever else has changed. */
export const UPDATE_NEEDED = 426
