import { CODE_LENGTH } from "@tact/api"

export const newCode = (): string => {
  // 4294000000 is the largest multiple of a million that fits. The rest would
  // make some codes likelier than others.
  const [random = 0] = crypto.getRandomValues(new Uint32Array(1))
  return random < 4_294_000_000
    ? String(random % 10 ** CODE_LENGTH).padStart(CODE_LENGTH, "0")
    : newCode()
}
