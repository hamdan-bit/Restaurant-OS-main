import { useId, type ReactNode } from 'react'
import { Box, Dialog, Drawer, IconButton, Stack, Typography, useMediaQuery } from '@mui/material'
import { X } from 'lucide-react'
import GlassSurface from './GlassSurface'
import { ActionButton } from './ActionButton'
import { ActionBar } from './WorkspaceKit'

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  message: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
}) {
  const id = useId()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      aria-labelledby={id}
      aria-describedby={id + '-message'}
      maxWidth="xs"
      transitionDuration={reduced ? 0 : 180}
      slotProps={{ paper: { sx: { background: 'transparent', boxShadow: 'none', m: 2 } } }}
    >
      <GlassSurface variant="overlay">
        <Stack gap={2} p={3}>
          <Typography variant="h2" id={id}>
            {title}
          </Typography>
          <Typography id={id + '-message'} color="text.secondary">
            {message}
          </Typography>
          <ActionBar>
            <ActionButton variant="outlined" autoFocus onClick={onCancel}>
              Cancel
            </ActionButton>
            <ActionButton color="error" onClick={onConfirm}>
              {confirmLabel}
            </ActionButton>
          </ActionBar>
        </Stack>
      </GlassSurface>
    </Dialog>
  )
}

export function DetailDrawer({
  open,
  title,
  onClose,
  children,
  busy = false,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  busy?: boolean
}) {
  const id = useId()
  const reduced = useMediaQuery('(prefers-reduced-motion: reduce)')
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={busy ? undefined : onClose}
      transitionDuration={reduced ? 0 : 210}
      slotProps={{
        paper: {
          role: 'dialog',
          'aria-modal': true,
          'aria-labelledby': id,
          sx: {
            width: 'min(100vw,460px)',
            background: 'transparent',
            boxShadow: 'none',
            p: 1,
            boxSizing: 'border-box',
          },
        },
      }}
    >
      <GlassSurface variant="overlay" className="fp-detail-frame">
        <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} sx={{ p: 2 }}>
          <Typography variant="h2" id={id} sx={{ overflowWrap: 'anywhere' }}>
            {title}
          </Typography>
          <IconButton disabled={busy} aria-label="Close details" onClick={onClose}>
            <X size={20} />
          </IconButton>
        </Stack>
        <Box
          sx={{
            mx: 1,
            mb: 1,
            p: { xs: 2, sm: 2.5 },
            borderRadius: 1,
            bgcolor: 'background.paper',
            overflow: 'auto',
            flex: 1,
            overflowWrap: 'anywhere',
          }}
        >
          {children}
        </Box>
      </GlassSurface>
    </Drawer>
  )
}
