import Button, { type ButtonProps } from '@mui/material/Button'

export function ActionButton(props: ButtonProps) {
  return <Button type="button" variant="contained" aria-busy={props.loading ?? undefined} {...props} />
}
