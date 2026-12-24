/**
 * One home or phone gets a whole block of IPv6 addresses and can pick a new one
 * each time, so all addresses of a block count as one.
 */
export const networkOf = (address: string): string => {
  if (!address.includes(":")) return address
  const [start = "", end] = address.toLowerCase().split("::")
  const head = start === "" ? [] : start.split(":")
  const tail = end === undefined || end === "" ? [] : end.split(":")
  const zeros = end === undefined ? 0 : 8 - head.length - tail.length
  const groups = [...head, ...Array<string>(Math.max(zeros, 0)).fill("0"), ...tail]
  return groups
    .slice(0, 4)
    .map((group) => group.replace(/^0+(?=.)/, ""))
    .join(":")
}
