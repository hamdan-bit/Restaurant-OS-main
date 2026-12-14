import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { Button, Header, Segment } from 'semantic-ui-react'
import AppShell from '../components/AppShell'
import { useAuth } from '../contexts/AuthContext'
import {
  acceptManagerInvitation,
  getMyPendingManagerInvitations,
  type PendingManagerInvitation,
} from '../lib/data-services'
import { supabase } from '../lib/supabase'
import { LoadingState, StatePage } from './StatePage'
import './StatePage.css'

function formatPreset(preset: string) {
  if (preset === 'SENIOR_MANAGER') return 'Senior Manager'
  if (preset === 'SHIFT_LEAD') return 'Shift Lead'
  return 'Floor Manager'
}

function presetPermissionsSummary(preset: string) {
  if (preset === 'SENIOR_MANAGER') {
    return 'Full floor & shift operations, order cancellations, sales reports & exports, and staff visibility.'
  }
  if (preset === 'SHIFT_LEAD') {
    return 'Live orders & kitchen coordination, menu availability, table sessions, order history, and operations reports.'
  }
  return 'Incoming & active orders, kitchen coordination, table monitoring, customer lookup, and physical payments.'
}

export default function AcceptInvite() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const queryInvitationId = searchParams.get('invitationId')?.trim() || ''
  const metadataInvitationId =
    typeof user?.user_metadata?.manager_invitation_id === 'string'
      ? user.user_metadata.manager_invitation_id
      : ''

  const needsPasswordSetup = Boolean(
    user?.user_metadata?.manager_invitation_id && !user?.user_metadata?.password_set,
  )

  const [invitations, setInvitations] = useState<PendingManagerInvitation[]>([])
  const [loading, setLoading] = useState(true)
  const [acceptingId, setAcceptingId] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [skipPassword, setSkipPassword] = useState(!needsPasswordSetup)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    getMyPendingManagerInvitations()
      .then((rows) => {
        if (active) setInvitations(rows)
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Unable to load invitations.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  const targetInvitationId =
    invitations[0]?.id || queryInvitationId || metadataInvitationId

  const handleAccept = async (invitationId: string) => {
    setError(null)
    if (!skipPassword) {
      if (password.length < 8) {
        setError('Please choose a password of at least 8 characters.')
        return
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.')
        return
      }
    }

    setAcceptingId(invitationId)
    try {
      if (!skipPassword && password) {
        const { error: pwError } = await supabase.auth.updateUser({
          password,
          data: { password_set: true },
        })
        if (pwError) throw new Error(pwError.message)
      }
      await acceptManagerInvitation(invitationId)
      navigate('/manager', { replace: true })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to accept invitation.')
    } finally {
      setAcceptingId('')
    }
  }

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault()
    if (targetInvitationId) {
      void handleAccept(targetInvitationId)
    }
  }

  if (loading) {
    return <LoadingState message="Checking your manager invitation…" />
  }

  if (!invitations.length && !targetInvitationId) {
    return (
      <StatePage
        role="manager"
        title="No pending invitations"
        message="There are no active manager invitations for your email address. Ask the restaurant owner to send a new invitation if needed."
        action={{ label: 'Go to dashboard', to: '/dashboard' }}
      />
    )
  }

  const primaryInvite = invitations[0]

  return (
    <AppShell role="manager">
      <Segment
        className="state-page"
        style={{ width: '100%', maxWidth: 480, boxSizing: 'border-box' }}
      >
        <span className="state-mark">✓</span>
        <p className="state-eyebrow">FairPrice Manager Invitation</p>
        <Header as="h1">
          {primaryInvite
            ? `Join ${primaryInvite.restaurant_name}`
            : 'Accept manager invitation'}
        </Header>
        <p>
          {primaryInvite
            ? `You've been invited as ${formatPreset(primaryInvite.preset)} for ${primaryInvite.restaurant_name}${primaryInvite.restaurant_address ? ` (${primaryInvite.restaurant_address})` : ''}.`
            : 'Set your password and confirm below to activate your manager access.'}
        </p>
        {primaryInvite && (
          <p style={{ fontSize: 13, opacity: 0.85, marginTop: 6 }}>
            <strong>Role permissions:</strong> {presetPermissionsSummary(primaryInvite.preset)}
          </p>
        )}

        {error && (
          <p style={{ color: '#b42318', fontWeight: 600, marginTop: 10 }}>{error}</p>
        )}

        <form
          onSubmit={handleSubmit}
          style={{
            display: 'grid',
            gap: 12,
            marginTop: 18,
            width: '100%',
            minWidth: 0,
            textAlign: 'left',
          }}
        >
          {!skipPassword && (
            <>
              <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600, minWidth: 0 }}>
                Create password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="At least 8 characters"
                  style={{
                    width: '100%',
                    minWidth: 0,
                    boxSizing: 'border-box',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                  }}
                />
              </label>
              <label style={{ display: 'grid', gap: 6, fontSize: 13, fontWeight: 600, minWidth: 0 }}>
                Confirm password
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Re-enter your password"
                  style={{
                    width: '100%',
                    minWidth: 0,
                    boxSizing: 'border-box',
                    padding: '10px 12px',
                    borderRadius: 8,
                    border: '1px solid #cbd5e1',
                  }}
                />
              </label>
            </>
          )}

          <Button
            type="submit"
            primary
            fluid
            className="state-action state-button"
            disabled={Boolean(acceptingId)}
            style={{ width: '100%', whiteSpace: 'normal' }}
          >
            {acceptingId
              ? 'Activating access…'
              : skipPassword
                ? `Accept & Enter ${primaryInvite?.restaurant_name ?? 'Workspace'}`
                : `Set Password & Enter ${primaryInvite?.restaurant_name ?? 'Workspace'}`}
          </Button>

          <button
            type="button"
            onClick={() => setSkipPassword((prev) => !prev)}
            style={{
              width: '100%',
              background: 'transparent',
              border: 'none',
              color: '#467061',
              fontSize: 12,
              lineHeight: 1.4,
              cursor: 'pointer',
              textDecoration: 'underline',
              whiteSpace: 'normal',
              textAlign: 'center',
              padding: '4px 0',
            }}
          >
            {needsPasswordSetup
              ? (skipPassword ? 'Set a new password instead' : 'I already have a password — skip password setup')
              : (skipPassword ? 'Set or update my password first' : 'Skip password setup')}
          </button>
        </form>
      </Segment>
    </AppShell>
  )
}
