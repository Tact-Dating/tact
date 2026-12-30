/**
 * Deletes files, but not while something still reads them. Then they go right after that. The words
 * of a voice message are written down after it was sent, when the chat doesn't need its file any more.
 */
export const makeInUse = (deleteFile: (uri: string) => void) => {
  const readers = new Map<string, number>()
  const unwanted = new Set<string>()
  return {
    /** Gives back what to call when it isn't needed any more. */
    use: (uri: string) => {
      readers.set(uri, (readers.get(uri) ?? 0) + 1)
      return () => {
        const left = (readers.get(uri) ?? 1) - 1
        if (left > 0) return void readers.set(uri, left)
        readers.delete(uri)
        if (unwanted.delete(uri)) deleteFile(uri)
      }
    },
    forget: (uri: string) => {
      if (readers.has(uri)) unwanted.add(uri)
      else deleteFile(uri)
    },
  }
}
