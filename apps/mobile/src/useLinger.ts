import { useEffect, useState } from "react"

/** True while `active` is, and a little longer, for what is still seen behind the next thing. */
export const useLinger = (active: boolean, milliseconds: number) => {
  const [lingers, setLingers] = useState(active)
  if (active && !lingers) setLingers(true)
  useEffect(() => {
    if (active) return
    const timer = setTimeout(() => setLingers(false), milliseconds)
    return () => clearTimeout(timer)
  }, [active, milliseconds])
  return active || lingers
}
