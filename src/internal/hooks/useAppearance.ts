import { useState } from 'react'
import useMediaQuery from '@mui/material/useMediaQuery'

export const options = ['system', 'light', 'dark'] as const
export type Preference = (typeof options)[number]
const key = 'fairprice.workspace.appearance'

function readPreference(): Preference {
  try {
    const saved = localStorage.getItem(key)
    return options.find((option) => option === saved) ?? 'system'
  } catch {
    return 'system'
  }
}

export function useAppearance() {
  const [preference, setPreference] = useState(readPreference)
  const dark = useMediaQuery('(prefers-color-scheme: dark)', { noSsr: true })
  const mode = preference === 'system' ? (dark ? 'dark' : 'light') : preference
  function choose(value: Preference) {
    setPreference(value)
    try {
      localStorage.setItem(key, value)
    } catch {
      // Private browsing may restrict storage. Keep the current view usable.
    }
  }
  return { preference, mode, choose }
}
