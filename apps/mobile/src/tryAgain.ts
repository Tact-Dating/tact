/** For what the server knows by its id, so that a second time changes nothing if the first arrived. */
export const tryAgain = <A>(send: () => Promise<A>): Promise<A> => send().catch(() => send())
