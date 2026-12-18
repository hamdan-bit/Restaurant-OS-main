import { createTheme, type PaletteMode } from '@mui/material/styles'
import { workspaceColors } from '../data/palette'

export function workspaceTheme(mode: PaletteMode, container: () => HTMLElement | null) {
  const c = workspaceColors[mode]
  const focus = { outline: '3px solid ' + c.accent, outlineOffset: 3 }
  return createTheme({
    spacing: 8,
    shape: { borderRadius: 8 },
    palette: {
      mode,
      background: { default: c.canvas, paper: c.paper },
      primary: { main: c.accent, contrastText: mode === 'dark' ? '#201C19' : '#fff' },
      text: { primary: c.ink, secondary: c.muted },
      divider: c.border,
      success: { main: c.success },
      warning: { main: c.warning },
      error: { main: c.error },
      info: { main: c.info },
    },
    typography: {
      fontFamily: '"Manrope", system-ui, sans-serif',
      h1: {
        fontFamily: 'var(--font-display)',
        fontSize: 'clamp(27px,3vw,34px)',
        fontWeight: 650,
        lineHeight: 1.18,
        letterSpacing: '-0.025em',
      },
      h2: { fontFamily: 'var(--font-display)', fontSize: '21px', fontWeight: 650, lineHeight: 1.25, letterSpacing: '-0.015em' },
      body1: { fontSize: '1rem' },
      body2: { fontSize: '0.875rem', lineHeight: 1.5 },
      button: { fontWeight: 650, textTransform: 'none' },
    },
    components: {
      MuiModal: { defaultProps: { container } },
      MuiPopover: { defaultProps: { container, transitionDuration: 180 } },
      MuiTooltip: { defaultProps: { enterDelay: 250, leaveDelay: 80 } },
      MuiCollapse: { defaultProps: { timeout: 220 } },
      MuiDialog: { defaultProps: { transitionDuration: { enter: 260, exit: 180 } } },
      MuiDrawer: { defaultProps: { transitionDuration: { enter: 260, exit: 180 } } },
      MuiPopper: { defaultProps: { container } },
      MuiButtonBase: { styleOverrides: { root: { '&.Mui-focusVisible': focus } } },
      MuiButton: {
        defaultProps: { disableElevation: true },
        styleOverrides: { root: { minHeight: 44, paddingInline: 18 } },
      },
      MuiCard: {
        defaultProps: { variant: 'outlined' },
        styleOverrides: { root: { borderRadius: 10, backgroundImage: 'none' } },
      },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: c.paper,
            // The notched fieldset alone draws focus, including keyboard focus.
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderWidth: 2 },
          },
        },
      },
      MuiMenu: { defaultProps: { slotProps: { paper: { elevation: 0 } } } },
    },
  })
}
