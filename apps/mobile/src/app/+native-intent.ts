/**
 * "tact://signin" brings a login back from the browser. The sign-in screen is
 * already waiting for it, so the router must not go anywhere.
 */
export const redirectSystemPath = ({ path }: { path: string }) =>
  /^(tact:\/\/|\/)?signin\b/.test(path) || path.includes("/--/signin") ? null : path
