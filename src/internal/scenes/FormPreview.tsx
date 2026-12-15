import { useState } from 'react'
import { boolean, number, object, string } from 'yup'
import { Stack, Typography } from '@mui/material'
import WorkspaceTheme from '../theme/WorkspaceTheme'
import AppearancePicker from '../components/AppearancePicker'
import EditDrawer from '../components/EditDrawer'
import { InputField, AvailabilityField, OptionField } from '../components/FormFields'
import { ActionButton } from '../components/ActionButton'

const schema = object({
  name: string().trim().required('Enter an item name'),
  price: number()
    .typeError('Enter a number')
    .min(0, 'Use zero or a positive price')
    .integer('Use whole UGX')
    .required('Enter a price'),
  available: boolean().required(),
  category: string().required('Choose a category'),
  station: string().required('Choose a station'),
  date: string().required('Choose a date'),
})
const options = (names: string[]) => names.map((value) => ({ label: value, value }))

// Development fixture only. No service calls or persisted data.
export default function FormPreview() {
  const [editing, setEditing] = useState(false)
  const [calls, setCalls] = useState(0)
  return (
    <WorkspaceTheme>
      {(appearance) => (
        <Stack gap={2} alignItems="center" p={4} minHeight="100dvh">
          <AppearancePicker {...appearance} />
          <Typography variant="h1">Menu form preview</Typography>
          <Typography>Use “Reject” as the name to simulate a failed save.</Typography>
          <ActionButton onClick={() => setEditing(true)}>Edit sample item</ActionButton>
          <output>Save attempts: {calls}</output>
          {editing && (
            <EditDrawer
              title="Edit menu item"
              initial={{
                name: 'Spiced milk tea',
                price: 4500,
                available: true,
                category: 'Drinks',
                station: 'Bar',
                date: '2026-12-15',
              }}
              schema={schema}
              close={() => setEditing(false)}
              save={async (values) => {
                setCalls((n) => n + 1)
                await new Promise((resolve) => setTimeout(resolve, 550))
                if (values.name === 'Reject')
                  throw new Error('Save rejected. Your edits are still here.')
              }}
            >
              <InputField name="name" label="Item name" required />
              <InputField kind="money" name="price" label="Price" currency="UGX" required />
              <OptionField
                name="category"
                label="Category"
                options={options(['Drinks', 'Breakfast', 'Lunch'])}
              />
              <OptionField
                searchable
                name="station"
                label="Preparation station"
                options={options(['Bar', 'Coffee counter', 'Kitchen'])}
              />
              <InputField name="date" label="Available from" kind="date" />
              <AvailabilityField name="available" label="Available to order" />
            </EditDrawer>
          )}
        </Stack>
      )}
    </WorkspaceTheme>
  )
}
