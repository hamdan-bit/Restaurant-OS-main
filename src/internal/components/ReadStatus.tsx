import { useEffect } from 'react'
import Box from '@mui/material/Box'
import { Clock3, CheckCircle2, WifiOff } from 'lucide-react'
import GlassSurface from './GlassSurface'
import { ActionButton } from './ActionButton'
import type { useWorkspaceRead } from '../hooks/useWorkspaceRead'

export function ReadStatus({
  state,
  compact = false,
}: {
  state: ReturnType<typeof useWorkspaceRead>
  compact?: boolean
}) {
  const { at, refreshing, offline, error, refresh } = state
  return (
    <Box sx={{ display: 'grid', gap: 1, alignSelf: 'center', minWidth: 0, mb: compact ? 0 : 1.5 }}>
      <Box
        sx={{
          display: 'flex',
          alignItems: 'center',
          gap: 0.8,
          color: 'text.secondary',
          fontSize: 13,
          fontWeight: 600,
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        {offline ? <WifiOff size={16} aria-hidden /> : <Clock3 size={16} aria-hidden />}
        <span role="status" aria-live="polite">
          {offline ? 'Browser offline' : refreshing ? 'Updating…' : ''}
        </span>
        {at && (
          <time dateTime={at.toISOString()} title={at.toLocaleString()}>
            {(offline || refreshing) && '· '}Last read {at.toLocaleTimeString()}
          </time>
        )}
      </Box>
      {error && (
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.5,
            p: 1.5,
            borderRadius: 1,
            bgcolor: 'background.paper',
            color: 'error.main',
            overflowWrap: 'anywhere',
          }}
        >
          <span role="alert">
            {at && 'Refresh failed. Showing previous data. '}
            {error}
          </span>
          <ActionButton size="small" variant="outlined" loading={refreshing} onClick={refresh}>
            Retry
          </ActionButton>
        </Box>
      )}
    </Box>
  )
}

export function SaveNotice({
  message,
  clear,
}: {
  message: string | null
  clear: (value: null) => void
}) {
  useEffect(() => {
    if (!message) return
    const timer = window.setTimeout(() => clear(null), 5000)
    return () => window.clearTimeout(timer)
  }, [message, clear])

  return (
    <Box
      role="status"
      aria-live="polite"
      aria-atomic="true"
      sx={{
        position: 'fixed',
        bottom: 'max(20px, env(safe-area-inset-bottom))',
        right: 16,
        maxWidth: 'calc(100vw - 32px)',
        zIndex: 'snackbar',
        pointerEvents: 'none',
      }}
    >
      {message && (
        <GlassSurface variant="floating" className="fp-notice">
          <Box
            sx={{ display: 'flex', alignItems: 'center', gap: 1, px: 2, py: 1.5, fontWeight: 600 }}
          >
            <CheckCircle2 size={20} aria-hidden />
            {message}
          </Box>
        </GlassSurface>
      )}
    </Box>
  )
}
