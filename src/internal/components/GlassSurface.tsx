import Box from '@mui/material/Box'
import type { ReactNode } from 'react'
import { workspaceColors } from '../data/palette'

interface Props {
  children: ReactNode
  variant: 'header' | 'floating' | 'overlay'
  className?: string
  'aria-label'?: string
}

export default function GlassSurface({ variant, ...props }: Props) {
  return (
    <Box
      {...props}
      component={variant === 'header' ? 'header' : 'section'}
      sx={(theme) => {
        const colors = workspaceColors[theme.palette.mode]
        const bar = variant === 'header'
        const filter = bar ? 'blur(16px) saturate(125%)' : 'blur(20px) saturate(120%)'
        // Filter a separate layer so the profile popover can blur the page behind the header.
        return {
          '&&': {
            position: bar ? 'sticky' : 'relative',
            isolation: 'isolate',
            background: 'transparent',
            color: colors.ink,
            border: bar ? 0 : '1px solid ' + colors.border,
            borderBottom: '1px solid ' + colors.border,
            borderRadius: bar ? 0 : '16px',
            boxShadow: 'inset 0 1px ' + colors.edge + (bar ? '' : ', 0 12px 32px rgba(36,27,23,.10)'),
            '&::before': {
              content: '""',
              position: 'absolute',
              inset: 0,
              zIndex: -1,
              pointerEvents: 'none',
              borderRadius: 'inherit',
              background: colors.paper,
              '@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))': {
                background: colors.glass,
                backdropFilter: filter,
                WebkitBackdropFilter: filter,
              },
              '@media (prefers-reduced-transparency: reduce), (forced-colors: active)': {
                background: colors.paper,
                backdropFilter: 'none',
                WebkitBackdropFilter: 'none',
              },
            },
            '&.profile-menu': { position: 'absolute' },
          },
        }
      }}
    />
  )
}
