/** Whoever asks for the same thing while it is on its way waits for the first one. */
export const oncePer = <Rest extends ReadonlyArray<unknown>, A>(
  start: (key: string, ...rest: Rest) => Promise<A>,
) => {
  const running = new Map<string, Promise<A>>()
  return (key: string, ...rest: Rest): Promise<A> => {
    const known = running.get(key)
    if (known !== undefined) return known
    const next = start(key, ...rest).finally(() => running.delete(key))
    running.set(key, next)
    return next
  }
}

/** Does one thing after the other, in the order in which they were asked for. */
export const oneByOne = () => {
  let last: Promise<unknown> = Promise.resolve()
  return <A>(work: () => Promise<A>): Promise<A> => {
    const next = last.then(work)
    last = next.catch(() => {})
    return next
  }
}
