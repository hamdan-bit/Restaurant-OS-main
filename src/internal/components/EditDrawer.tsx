import { useRef, useState, type ReactNode } from 'react'
import { Form, Formik, type FormikValues } from 'formik'
import type { ObjectSchema, InferType } from 'yup'
import { Alert, Stack } from '@mui/material'
import { ActionButton } from './ActionButton'
import { ActionBar } from './WorkspaceKit'
import { ConfirmDialog, DetailDrawer } from './WorkspaceOverlays'

interface Props<T extends FormikValues> {
  title: string
  initial: T
  schema: ObjectSchema<T>
  save: (values: InferType<ObjectSchema<T>>) => Promise<void>
  close: () => void
  children: ReactNode
}

// Mount for the current edit session only. A rejected save leaves all fields in place.
export default function EditDrawer<T extends FormikValues>({
  title,
  initial,
  schema,
  save,
  close,
  children,
}: Props<T>) {
  const [confirm, setConfirm] = useState(false)
  const pending = useRef(false)
  return (
    <Formik
      initialValues={initial}
      validationSchema={schema}
      onSubmit={async (values, helpers) => {
        if (pending.current) return
        pending.current = true
        helpers.setStatus(undefined)
        try {
          await save(schema.cast(values))
          close()
        } catch (error) {
          helpers.setStatus(error instanceof Error ? error.message : 'Unable to save. Try again.')
        } finally {
          pending.current = false
        }
      }}
    >
      {({ dirty, isSubmitting, status }) => {
        const cancel = () => (dirty ? setConfirm(true) : close())
        return (
          <DetailDrawer title={title} open busy={isSubmitting} onClose={cancel}>
            <Form noValidate aria-busy={isSubmitting}>
              <Stack
                component="fieldset"
                disabled={isSubmitting}
                gap={2.5}
                sx={{ minWidth: 0, m: 0, p: 0, border: 0 }}
              >
                {children}
                {status && <Alert severity="error">{status}</Alert>}
                <ActionBar>
                  <ActionButton type="submit" disabled={isSubmitting}>
                    {isSubmitting ? 'Saving…' : 'Save changes'}
                  </ActionButton>
                  <ActionButton variant="outlined" onClick={cancel} disabled={isSubmitting}>
                    Cancel
                  </ActionButton>
                </ActionBar>
              </Stack>
            </Form>
            <ConfirmDialog
              open={confirm}
              title="Discard changes?"
              message="Your edits have not been saved."
              confirmLabel="Discard changes"
              onConfirm={close}
              onCancel={() => setConfirm(false)}
            />
          </DetailDrawer>
        )
      }}
    </Formik>
  )
}
