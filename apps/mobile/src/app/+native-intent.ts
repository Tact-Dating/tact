import { bringCode, invitationIn } from "../invites/linkedCode.ts"

/**
 * "tact://signin" brings a login back from the browser. The sign-in screen is
 * already waiting for it, so the router must not go anywhere. Neither must it for an
 * invitation: what happens with the code depends on whether someone is signed in.
 */
export const redirectSystemPath = ({ path }: { path: string }) => {
  const invitation = invitationIn(path)
  if (invitation?.code) bringCode(invitation.code)
  const isSignIn = /^(tact:\/\/|\/)?signin\b/.test(path) || path.includes("/--/signin")
  return invitation || isSignIn ? null : path
}
