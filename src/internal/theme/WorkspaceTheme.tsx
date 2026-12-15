import { useMemo, useId, type ReactNode } from 'react'
import { ThemeProvider } from '@mui/material/styles'
import Box from '@mui/material/Box'
import { useAppearance } from '../hooks/useAppearance'
import { workspaceColors } from '../data/palette'
import { workspaceTheme } from './workspace'
import './workspace.css'

export default function WorkspaceTheme({
  children,
}: {
  children: (appearance: ReturnType<typeof useAppearance>) => ReactNode
}) {
  const rootId = useId()
  const appearance = useAppearance()
  const { mode } = appearance
  const theme = useMemo(
    () => workspaceTheme(mode, () => document.getElementById(rootId)),
    [mode, rootId],
  )
  const c = workspaceColors[mode]
  return (
    <ThemeProvider theme={theme}>
      <Box
        id={rootId}
        className="fp-workspace"
        data-theme={mode}
        sx={{
          colorScheme: mode,
          color: c.ink,
          bgcolor: c.canvas,
          '--bg': c.canvas,
          '--bg-canvas': c.canvas,
          '--surface': c.paper,
          '--surface-card': c.paper,
          '--surface-soft': c.soft,
          '--surface-tint': c.soft,
          '--sidebar-bg': c.sidebar,
          '--text': c.muted,
          '--text-muted': c.muted,
          '--text-primary': c.ink,
          '--text-h': c.ink,
          '--border': c.border,
          '--border-light': c.border,
          '--accent': c.accent,
          '--accent-primary': c.accent,
          '--accent-border': c.accent,
          '--herb': c.success,
        }}
      >
        {children(appearance)}
      </Box>
    </ThemeProvider>
  )
}
