import { ReportedPage, type UserId } from "@tact/api"
import { Schema } from "effect"
import { useRouter } from "expo-router"

const Text = Schema.fromJsonString(ReportedPage)
const encode = Schema.encodeSync(Text)
const decode = Schema.decodeUnknownOption(Text)

/** Opens the report about someone, and takes along the page of their profile that was open. */
export const useOpenReport = () => {
  const router = useRouter()
  return (id: UserId, open: ReportedPage) =>
    router.push({ pathname: "/report/[id]", params: { id, open: encode(open) } })
}

/** The page from the address of the report screen, where it came from a profile. */
export const pageFrom = (open: string | undefined): ReportedPage | undefined => {
  const page = decode(open)
  return page._tag === "Some" ? page.value : undefined
}
