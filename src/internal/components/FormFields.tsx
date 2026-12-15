import { useId } from 'react'
import { useField } from 'formik'
import {
  Autocomplete,
  FormControl,
  FormControlLabel,
  FormHelperText,
  InputAdornment,
  MenuItem,
  Switch,
  TextField,
} from '@mui/material'

type Base = { name: string; label: string; disabled?: boolean; required?: boolean }
type Option = { value: string; label: string }
export function FieldError({ error, id }: { error?: string; id?: string }) {
  return error ? (
    <FormHelperText error id={id} role="alert">
      {error}
    </FormHelperText>
  ) : null
}
export function InputField({
  kind = 'text',
  currency,
  ...props
}: Base & { kind?: 'text' | 'date' | 'money'; currency?: string }) {
  const [field, meta] = useField<string | number | null>(props.name)
  const error = meta.touched ? meta.error : undefined
  return (
    <TextField
      fullWidth
      {...props}
      {...field}
      value={field.value ?? ''}
      type={kind === 'date' ? 'date' : 'text'}
      error={!!error}
      helperText={error}
      slotProps={{
        inputLabel: kind === 'date' ? { shrink: true } : undefined,
        htmlInput: { inputMode: kind === 'money' ? 'decimal' : undefined },
        input: {
          startAdornment:
            kind === 'money' && currency ? (
              <InputAdornment position="start">{currency}</InputAdornment>
            ) : undefined,
        },
      }}
    />
  )
}
export function AvailabilityField({ label, ...props }: Base) {
  const [field, meta] = useField<boolean>({ name: props.name, type: 'checkbox' })
  const id = useId()
  const error = meta.touched ? meta.error : undefined
  return (
    <FormControl error={!!error}>
      <FormControlLabel
        label={label}
        control={
          <Switch
            {...props}
            name={field.name}
            onChange={field.onChange}
            onBlur={field.onBlur}
            checked={!!field.value}
            slotProps={{ input: { 'aria-describedby': error ? id : undefined } }}
          />
        }
      />
      <FieldError id={id} error={error} />
    </FormControl>
  )
}
export function OptionField({
  options,
  searchable = false,
  ...props
}: Base & { options: Option[]; searchable?: boolean }) {
  const [field, meta, helpers] = useField<string>(props.name)
  const error = meta.touched ? meta.error : undefined
  if (searchable)
    return (
      <Autocomplete
        options={options}
        disablePortal
        disabled={props.disabled}
        value={options.find((o) => o.value === field.value) ?? null}
        isOptionEqualToValue={(a, b) => a.value === b.value}
        onChange={(_, next) => void helpers.setValue(next?.value ?? '')}
        onBlur={() => void helpers.setTouched(true)}
        renderInput={(params) => (
          <TextField
            {...params}
            label={props.label}
            required={props.required}
            error={!!error}
            helperText={error}
          />
        )}
      />
    )
  return (
    <TextField
      select
      fullWidth
      {...props}
      {...field}
      value={field.value ?? ''}
      error={!!error}
      helperText={error}
    >
      {options.map((o) => (
        <MenuItem key={o.value} value={o.value}>
          {o.label}
        </MenuItem>
      ))}
    </TextField>
  )
}
