import { useId } from 'react'
import Box from '@mui/material/Box'
import { options, type useAppearance } from '../hooks/useAppearance'

export default function AppearancePicker({ preference, choose }: ReturnType<typeof useAppearance>) {
  const id = useId()
  return (
    <Box
      component="label"
      htmlFor={id}
      title={'Appearance: ' + preference}
      sx={(theme) => ({
        position: 'relative',
        display: 'grid',
        placeItems: 'center',
        width: 44,
        height: 44,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        borderRadius: 1,
        color: 'text.primary',
        '&:focus-within': { outline: '3px solid ' + theme.palette.primary.main, outlineOffset: 2 },
      })}
    >
      <svg
        aria-hidden="true"
        width="20"
        height="20"
        viewBox="0 0 24 24"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
      >
        {preference === 'system' ? (
          <>
            <rect x="2" y="4" width="20" height="14" rx="3" />
            <path d="M8 21h8m-4 0v-3" />
          </>
        ) : preference === 'dark' ? (
          <path d="M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z" />
        ) : (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1" />
          </>
        )}
      </svg>
      <select
        id={id}
        aria-label="Workspace appearance"
        value={preference}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          opacity: 0,
          cursor: 'pointer',
        }}
        onChange={(event) => {
          const selected = options.find((option) => option === event.target.value)
          if (selected) choose(selected)
        }}
      >
        {options.map((option) => (
          <option key={option} value={option}>
            {option === 'system' ? 'Use device theme' : option === 'dark' ? 'Dark' : 'Light'}
          </option>
        ))}
      </select>
    </Box>
  )
}
