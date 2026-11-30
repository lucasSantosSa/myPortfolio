import { useSyncExternalStore } from 'react'

/**
 * Whether the `whoami` intro ran on this page load: the logo then keeps the typed `whoami`
 * where `LS` would be, so the site looks built around the command, until the next reload.
 */
let typed = false
const listeners = new Set<() => void>()

export function setBootTyped(value: boolean) {
  if (typed === value) return
  typed = value
  listeners.forEach((l) => l())
}

export function useBootTyped(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => typed,
    () => false,
  )
}
