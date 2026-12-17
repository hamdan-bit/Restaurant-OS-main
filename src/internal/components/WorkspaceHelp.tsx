import { useState } from 'react'
import { Accordion, AccordionDetails, AccordionSummary, Button, Stack, Typography } from '@mui/material'
import { ChevronDown, CircleHelp } from 'lucide-react'
import { DetailDrawer } from './WorkspaceOverlays'
import { SearchFilter } from './WorkspaceKit'

const articles = {
  owner: [
    ['How do I invite staff?', 'Open Staff & Managers, select Add staff, enter their full name and email, then choose an available permission preset and Send invitation. Check the result for delivery or sign-in instructions.'],
    ['Can I edit or revoke an invitation?', 'Open Staff & Managers and filter by Pending. Select Edit to change the name or permission preset. Select Revoke and confirm to cancel a pending invitation.'],
    ['How do I remove access?', 'For an accepted invitation linked to a user, select Remove access and confirm. This uses the existing restaurant access removal operation. Accepted invitation records are not a live roster.'],
    ['How do I update my profile?', 'In Restaurant settings, use Your profile to save your name, upload a photo, use the camera, or remove the existing photo.'],
    ['Where do I change restaurant or POS settings?', 'In Restaurant settings, use Save settings for the restaurant profile and Save POS settings for the optional connector. Test connection is available when a POS connection exists; it may contact the configured service.'],
    ['Where is subscription information?', 'Open Subscription & Billing to review existing billing records. Use only the available controls; the help panel does not change payments.'],
  ],
  manager: [
    ['How do I update my profile?', 'Open Manager account. Save your name, upload a profile photo, use the camera, or remove the existing photo. Your sign-in email is displayed separately.'],
    ['Where do I see my orders?', 'Open the manager orders workspace. Use the filters and search in the views available to your assigned permissions.'],
    ['Why are some actions missing?', 'Available pages and actions depend on your assigned restaurant permissions and the current record status. Ask the restaurant owner about access.'],
  ],
}
export default function WorkspaceHelp({ audience }: { audience:'owner'|'manager' }) {
  const [open,setOpen] = useState(false)
  const [query,setQuery] = useState('')
  const rows = articles[audience].filter(([question,answer]) => (question+' '+answer).toLowerCase().includes(query.trim().toLowerCase()))
  return <>
    <Button variant="outlined" startIcon={<CircleHelp size={17}/>} onClick={() => {setQuery('');setOpen(true)}}>Help</Button>
    <DetailDrawer title="Workspace help" open={open} onClose={() => setOpen(false)}>
      <Stack spacing={2}>
        <SearchFilter value={query} onChange={setQuery} label="Search help"/>
        {!rows.length && <Typography role="status">No matching help articles.</Typography>}
        <Stack>{rows.map(([question,answer]) => <Accordion key={question} disableGutters><AccordionSummary expandIcon={<ChevronDown size={18}/>}><Typography fontWeight={600}>{question}</Typography></AccordionSummary><AccordionDetails><Typography color="text.secondary">{answer}</Typography></AccordionDetails></Accordion>)}</Stack>
      </Stack>
    </DetailDrawer>
  </>
}
