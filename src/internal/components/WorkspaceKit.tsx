import type { ReactNode } from 'react'
import {
  Box,
  Chip,
  InputAdornment,
  MenuItem,
  Stack,
  TextField,
  Typography,
  type ChipProps,
} from '@mui/material'
import { Search } from 'lucide-react'

export function ActionBar({ children }: { children: ReactNode }) {
  return (
    <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1.5}>
      {children}
    </Stack>
  )
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string
  subtitle?: string
  actions?: ReactNode
}) {
  return (
    <Stack direction="row" justifyContent="space-between" flexWrap="wrap" alignItems="center" gap={1.5}>
      <Box>
        <Typography variant="h1">{title}</Typography>
        {subtitle && <Typography variant="body2" color="text.secondary" mt={0.5}>
          {subtitle}
        </Typography>}
      </Box>
      {actions}
    </Stack>
  )
}

export function Metric({ label, value, icon }: { label: string; value: ReactNode; icon: ReactNode }) {
  return (
    <Stack className="fp-glass-metric"
      direction="row"
      gap={1.5}
      alignItems="center"
      sx={{
        p: { xs: 1, sm: 2 },
        borderRadius: 1.4,
        bgcolor: 'background.paper',
        border: 1,
        borderColor: 'divider',
        minWidth: 0,
      }}
    >
      <Box
        sx={(theme) => ({
          display: { xs: 'none', sm: 'grid' },
          placeItems: 'center',
          width: 38,
          height: 38,
          flexShrink: 0,
          borderRadius: 1,
          color: 'primary.main',
          background: theme.palette.primary.main + '16',
        })}
      >
        {icon}
      </Box>
      <Box>
        <Typography
          variant="body2"
          sx={{ fontSize: { xs: 12, sm: 14 }, minHeight: { xs: 36, sm: 0 } }}
          color="text.secondary"
        >
          {label}
        </Typography>
        <Typography
          fontWeight={700}
          fontSize={22}
          sx={{ fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}
        >
          {value}
        </Typography>
      </Box>
    </Stack>
  )
}

export function StatusChip({
  label,
  color = 'default',
}: {
  label: string
  color?: ChipProps['color']
}) {
  return (
    <Chip
      size="small"
      label={label}
      variant="outlined"
      color={color}
      sx={{ fontWeight: 600, fontSize: 12 }}
    />
  )
}

export function MoneyCell({ amount, currency }: { amount: number | null; currency: string }) {
  return (
    <Box
      component="span"
      sx={{ fontVariantNumeric: 'tabular-nums', fontWeight: 650, whiteSpace: 'nowrap' }}
    >
      {amount == null
        ? '—'
        : new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount)}
    </Box>
  )
}

export function SearchFilter({
  value,
  onChange,
  label,
}: {
  value: string
  onChange: (value: string) => void
  label: string
}) {
  return (
    <TextField
      type="search"
      size="small"
      value={value}
      placeholder={label}
      onChange={(e) => onChange(e.target.value)}
      slotProps={{
        htmlInput: { 'aria-label': label },
        input: {
          startAdornment: (
            <InputAdornment position="start">
              <Search size={17} />
            </InputAdornment>
          ),
        },
      }}
      sx={{
        flex: { xs: '1 1 100%', sm: '1 1 260px' },
        minWidth: 0,
        '& input::placeholder': { opacity: 1, color: 'text.secondary' },
      }}
    />
  )
}
export function ChoiceFilter({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: string
  options: { label: string; value: string }[]
  onChange: (value: string) => void
}) {
  return (
    <TextField
      label={label}
      select
      size="small"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      sx={{ flex: { xs: '1 1 120px', sm: '0 1 175px' }, minWidth: 120 }}
    >
      {options.map((option) => (
        <MenuItem key={option.value} value={option.value}>
          {option.label}
        </MenuItem>
      ))}
    </TextField>
  )
}
