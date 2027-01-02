import { callingCodeOf, type PhoneNumber } from "@tact/api"

/** "+48 ••• ••• 123" */
export const phoneLabel = (phone: PhoneNumber) =>
  `${callingCodeOf(phone)} ••• ••• ${phone.slice(-3)}`

/** "p•••@gmail.com". Empty when there is no email, or one from Apple that hides the real one. */
export const emailLabel = (email: string | null) => {
  if (email === null) return ""
  const at = email.lastIndexOf("@")
  const domain = email.slice(at)
  return domain === "@privaterelay.appleid.com" ? "" : `${email.slice(0, 1)}•••${domain}`
}
