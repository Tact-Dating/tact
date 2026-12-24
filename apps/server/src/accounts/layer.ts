import { Effect, Layer } from "effect"
import { Accounts } from "./Accounts.ts"
import { Auth, SignInSettings } from "./Auth.ts"
import { Logins } from "./Logins.ts"
import { PhoneCodes } from "./PhoneCodes.ts"
import { Scrambler } from "./Scrambler.ts"

/** Everything about accounts. It needs a database, the settings, and a way to send texts. */
export const accountsLayer = Accounts.layer.pipe(
  Layer.provideMerge(Logins.layer),
  Layer.provideMerge(Layer.merge(Auth.layer, PhoneCodes.layer)),
  // Profiles use it too, to sign the addresses of photos.
  Layer.provideMerge(
    Layer.unwrap(Effect.map(SignInSettings, (settings) => Scrambler.layer(settings.secret))),
  ),
)
