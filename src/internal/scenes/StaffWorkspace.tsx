import { useRef, useState } from 'react'
import { Alert, Box, Button, Card, MenuItem, Stack, TextField, Typography } from '@mui/material'
import type { GridColDef } from '@mui/x-data-grid'
import { useFormik } from 'formik'
import * as Yup from 'yup'
import { Mail, UserPlus, Users, ShieldCheck } from 'lucide-react'
import { inviteManager, removeManagerAccess, revokeManagerInvitation, updateManagerInvitation, type OwnerWorkspaceData } from '../../lib/data-services'
import RecordGrid from '../components/RecordGrid'
import { ChoiceFilter, Metric, PageHeader, SearchFilter, StatusChip } from '../components/WorkspaceKit'
import { ConfirmDialog, DetailDrawer } from '../components/WorkspaceOverlays'
import WorkspaceHelp from '../components/WorkspaceHelp'

const presets = { FLOOR_MANAGER: 'Floor manager', SHIFT_LEAD: 'Shift lead', SENIOR_MANAGER: 'Senior manager' } as const
type Preset = keyof typeof presets
type Invitation = OwnerWorkspaceData['invitations'][number]
type Fields = { name: string; email: string; preset: string }
const empty: Fields = { name: '', email: '', preset: 'FLOOR_MANAGER' }
const statuses = ['PENDING', 'ACCEPTED', 'REVOKED', 'EXPIRED']
const label = (preset: string) => presets[preset as Preset] ?? preset
const statusColor = (status: string) => status === 'PENDING' ? 'warning' : status === 'ACCEPTED' ? 'success' : 'default'
type Target = { row: Invitation; operation: 'revoke' | 'remove' }

export default function StaffWorkspace({ data, onSaved, refreshing, stale, onRefresh }: {
  data: OwnerWorkspaceData; onSaved: (message?: string) => void; refreshing: boolean; stale: boolean; onRefresh: () => void
}) {
  const [query, setQuery] = useState('')
  const [role, setRole] = useState('')
  const [status, setStatus] = useState('')
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState<Invitation | null>(null)
  const [target, setTarget] = useState<Target | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const locked = useRef(false)
  const unavailable = busy || refreshing || stale
  const invitations = data.invitations
  const rows = invitations.filter(row => (!role || row.preset === role) && (!status || row.status === status) &&
    [row.full_name, row.email, label(row.preset), row.status].some(value => value.toLowerCase().includes(query.trim().toLowerCase())))
  const clear = () => { setQuery(''); setRole(''); setStatus('') }
  const schema = Yup.object({
    name: Yup.string().trim().required('Enter the full name.'),
    email: Yup.string().trim().email('Enter a valid email address.').required('Enter an email address.').test('pending', 'A pending invitation already exists for this email.', value =>
      Boolean(editing) || !invitations.some(row => row.status === 'PENDING' && row.email.trim().toLowerCase() === value?.trim().toLowerCase())),
    preset: Yup.string().oneOf(Object.keys(presets), 'Choose an available permission preset.').required(),
  })
  const form = useFormik<Fields>({
    initialValues: empty, validationSchema: schema,
    onSubmit: async values => {
      if (locked.current || unavailable) return
      locked.current = true; setBusy(true); setError(''); setMessage('')
      try {
        if (editing) {
          await updateManagerInvitation(editing.id, values.name.trim(), values.preset)
          setMessage('Invitation updated.')
        } else {
          const email = values.email.trim()
          const result = await inviteManager({ restaurantId: data.restaurant.id, email, fullName: values.name.trim(), preset: values.preset as Preset })
          const inviteUrl = result.invitePath ? window.location.origin + result.invitePath : ''
          if (result.emailSent) setMessage(`Invitation email sent to ${email}.`)
          else if (result.existingUser) setMessage(`Invitation created for ${email} (existing account). They can sign in and accept it on their dashboard${inviteUrl ? ' or at ' + inviteUrl : ''}.`)
          else setMessage(`Invitation saved${result.warning ? ' (email delivery skipped: ' + result.warning + ')' : ''}.${inviteUrl ? ' Share this link with ' + email + ': ' + inviteUrl : ''}`)
        }
        setOpen(false); setEditing(null); onSaved()
      } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to save invitation.') }
      finally { locked.current = false; setBusy(false) }
    },
  })
  const start = (row: Invitation | null) => {
    if (unavailable || (row && row.status !== 'PENDING')) return
    setError(''); setMessage(''); setEditing(row)
    form.resetForm({ values: row ? { name: row.full_name, email: row.email, preset: row.preset } : empty })
    setOpen(true)
  }
  const confirm = async () => {
    if (!target || locked.current || unavailable) return
    const { row, operation } = target
    locked.current = true; setBusy(true); setError(''); setMessage(''); setTarget(null)
    try {
      if (operation === 'revoke' && row.status === 'PENDING') { await revokeManagerInvitation(row.id); onSaved('Invitation revoked.') }
      else if (operation === 'remove' && row.status === 'ACCEPTED' && row.invited_user_id) { await removeManagerAccess(row.invited_user_id); onSaved('Manager access removed.') }
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Unable to update access.') }
    finally { locked.current = false; setBusy(false) }
  }
  const actions = (row: Invitation) => <Stack direction="row" flexWrap="wrap" gap={0.5}>
    {row.status === 'PENDING' && <>
      <Button size="small" disabled={unavailable} onClick={() => start(row)} aria-label={'Edit invitation for ' + row.full_name}>Edit</Button>
      <Button size="small" color="error" disabled={unavailable} onClick={() => setTarget({row, operation:'revoke'})} aria-label={'Revoke invitation for ' + row.full_name}>Revoke</Button>
    </>}
    {row.status === 'ACCEPTED' && row.invited_user_id && <Button size="small" color="error" disabled={unavailable} onClick={() => setTarget({row, operation:'remove'})} aria-label={'Remove access for ' + row.full_name}>Remove access</Button>}
  </Stack>
  const columns: GridColDef<Invitation>[] = [
    { field:'full_name', headerName:'Name', minWidth:150, flex:1, hideable:false },
    { field:'email', headerName:'Email', minWidth:225, flex:1.5 },
    { field:'preset', headerName:'Permission preset', minWidth:140, flex:1, renderCell:p => <StatusChip label={label(p.row.preset)} color="info" /> },
    { field:'status', headerName:'Invitation status', minWidth:140, flex:1, renderCell:p => <StatusChip label={p.row.status} color={statusColor(p.row.status)} /> },
    { field:'actions', headerName:'Actions', width:180, sortable:false, hideable:false, renderCell:p => actions(p.row) },
  ]
  return <Stack spacing={2.5}>
    <PageHeader title="Staff invitations & access" subtitle="Manage invitations for this restaurant. Accepted invitations are not a live staff roster." actions={<Stack direction="row" gap={1} flexWrap="wrap">
      <Button variant="outlined" onClick={onRefresh} disabled={busy || refreshing}>Refresh</Button><WorkspaceHelp audience="owner" />
      <Button variant="contained" startIcon={<UserPlus size={18} />} onClick={() => start(null)} disabled={unavailable}>Add staff</Button>
    </Stack>} />
    {stale && <Alert severity="warning">Invitation records may be outdated. Refresh before changing access.</Alert>}
    {error && !open && <Alert severity="error">{error}</Alert>}
    {message && <Alert severity="success" sx={{overflowWrap:'anywhere'}}>{message}</Alert>}
    <Box sx={{display:'grid', gridTemplateColumns:{xs:'repeat(2,minmax(0,1fr))',md:'repeat(4,minmax(0,1fr))'}, gap:1.5}}>
      <Metric label="Loaded invitations" value={invitations.length} icon={<Users size={20}/>} />
      <Metric label="Pending" value={invitations.filter(r => r.status === 'PENDING').length} icon={<Mail size={20}/>} />
      <Metric label="Accepted" value={invitations.filter(r => r.status === 'ACCEPTED').length} icon={<ShieldCheck size={20}/>} />
      <Metric label="Revoked / expired" value={invitations.filter(r => ['REVOKED','EXPIRED'].includes(r.status)).length} icon={<Users size={20}/>} />
    </Box>
    <Card sx={{p:{xs:1.5,sm:2.5},minWidth:0}}>
      <RecordGrid title="Staff invitations" rows={rows} columns={columns} loading={refreshing} hasRecords={invitations.length>0} clear={clear}
        filters={<><SearchFilter label="Search staff invitations" value={query} onChange={setQuery}/><Box sx={{flex:{xs:"1 1 100%",sm:"0 1 192px"},"& .MuiFormControl-root":{width:"100%"}}}><ChoiceFilter label="Permission preset" value={role} onChange={setRole} options={[{value:'',label:'All presets'},...Object.entries(presets).map(([value,label])=>({value,label}))]}/></Box><Box sx={{flex:{xs:"1 1 100%",sm:"0 1 184px"},"& .MuiFormControl-root":{width:"100%"}}}><ChoiceFilter label="Invitation status" value={status} onChange={setStatus} options={[{value:'',label:'All statuses'},...statuses.map(value=>({value,label:value}))]}/></Box><Button onClick={clear}>Clear filters</Button></>}
        renderCard={row => <Stack spacing={1}><Typography fontWeight={700}>{row.full_name}</Typography><Typography color="text.secondary">{row.email}</Typography><Stack direction="row" gap={1} flexWrap="wrap"><StatusChip label={label(row.preset)} color="info"/><StatusChip label={row.status} color={statusColor(row.status)}/></Stack>{actions(row)}</Stack>} />
    </Card>
    <DetailDrawer title={editing ? 'Edit pending invitation' : 'Add staff'} open={open} onClose={() => setOpen(false)} busy={busy}>
      <Box component="form" noValidate onSubmit={form.handleSubmit}>
        <Stack spacing={2}>
          {error && <Alert severity="error">{error}</Alert>}
          <Typography color="text.secondary">Choose an existing permission preset. Account setup uses the existing secure invitation process.</Typography>
          <TextField label="Full name" required {...form.getFieldProps('name')} disabled={busy} error={Boolean(form.touched.name && form.errors.name)} helperText={form.touched.name && form.errors.name}/>
          <TextField label="Email" type="email" required {...form.getFieldProps('email')} disabled={busy || Boolean(editing)} error={Boolean(form.touched.email && form.errors.email)} helperText={form.touched.email && form.errors.email}/>
          <TextField label="Permission preset" select required {...form.getFieldProps('preset')} disabled={busy} error={Boolean(form.touched.preset && form.errors.preset)} helperText={form.touched.preset && form.errors.preset}>{Object.entries(presets).map(([value,name]) => <MenuItem key={value} value={value}>{name}</MenuItem>)}</TextField>
          <Button type="submit" variant="contained" disabled={busy || refreshing || stale} aria-busy={busy}>{busy ? 'Saving…' : editing ? 'Save invitation' : 'Send invitation'}</Button>
          <Button variant="outlined" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
        </Stack>
      </Box>
    </DetailDrawer>
    <ConfirmDialog open={Boolean(target)} title={target?.operation === 'remove' ? 'Remove restaurant access?' : 'Revoke invitation?'} message={target ? (target.operation === 'remove' ? `Remove restaurant access for ${target.row.full_name} (${target.row.email})?` : `Revoke the pending invitation for ${target.row.full_name} (${target.row.email})?`) : ''} confirmLabel={target?.operation === 'remove' ? 'Remove access' : 'Revoke invitation'} onConfirm={() => void confirm()} onCancel={() => setTarget(null)}/>
  </Stack>
}
