import type { PhoneNumber } from "@tact/api"

/** "+48 ••• ••• 123" */
export const phoneLabel = (phone: PhoneNumber) => `${phone.slice(0, 3)} ••• ••• ${phone.slice(-3)}`

/** "p•••@gmail.com". Apple can give out an address that hides the real one. */
export const emailLabel = (email: string | null) => {
  if (email === null) return "Connected"
  const at = email.lastIndexOf("@")
  const domain = email.slice(at)
  return domain === "@privaterelay.appleid.com"
    ? "Hidden email"
    : `${email.slice(0, 1)}•••${domain}`
}
