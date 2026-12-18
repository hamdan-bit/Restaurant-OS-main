import Button, { type ButtonProps } from '@mui/material/Button'

export function ActionButton(props: ButtonProps) {
  return <Button type="button" variant="contained" loadingIndicator={<span aria-label="Working" role="status" />} aria-busy={props.loading ?? undefined} {...props} />
}
