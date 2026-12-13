import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAuth } from '../contexts/AuthContext'
import { removeUserAvatar, updateUserFullName, uploadUserAvatar } from '../lib/data-services'
import './ProfileAvatarManager.css'

function getInitials(name: string) {
  return (
    name
      .split(/[\s._-]+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0])
      .join('')
      .toUpperCase() || 'FP'
  )
}

export default function ProfileAvatarManager({
  title = 'Your profile',
  embedded = false,
}: {
  title?: string
  embedded?: boolean
}) {
  const { user } = useAuth()
  const [saving, setSaving] = useState(false)
  const [savingName, setSavingName] = useState(false)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const videoRef = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const captureInputRef = useRef<HTMLInputElement | null>(null)

  const avatarUrl =
    typeof user?.user_metadata.avatar_url === 'string' && user.user_metadata.avatar_url.trim()
      ? user.user_metadata.avatar_url.trim()
      : null

  const currentName =
    (typeof user?.user_metadata.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    (typeof user?.user_metadata.owner_name === 'string' && user.user_metadata.owner_name.trim()) ||
    (typeof user?.user_metadata.name === 'string' && user.user_metadata.name.trim()) ||
    ''

  const displayName = currentName || user?.email?.split('@')[0] || 'Your profile'
  const [fullNameInput, setFullNameInput] = useState(currentName)

  useEffect(() => {
    setFullNameInput(currentName)
  }, [currentName])

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop())
      streamRef.current = null
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null
    }
    setCameraReady(false)
    setCameraOpen(false)
  }

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop())
        streamRef.current = null
      }
    }
  }, [])

  const handleNameSave = async (event: FormEvent) => {
    event.preventDefault()
    setSavingName(true)
    setMessage(null)
    setError(null)
    try {
      await updateUserFullName(fullNameInput)
      setMessage('Profile name updated.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to update profile name.')
    } finally {
      setSavingName(false)
    }
  }

  const handleFileUpload = async (file?: File) => {
    if (!file) return
    setSaving(true)
    setMessage(null)
    setError(null)
    try {
      await uploadUserAvatar(file)
      setMessage('Profile picture updated.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to upload profile picture.')
    } finally {
      setSaving(false)
    }
  }

  const startCamera = async () => {
    setMessage(null)
    setError(null)
    if (!navigator.mediaDevices?.getUserMedia) {
      captureInputRef.current?.click()
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 640 } },
        audio: false,
      })
      streamRef.current = stream
      setCameraOpen(true)
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream
          videoRef.current.play().then(() => setCameraReady(true)).catch(() => setCameraReady(true))
        }
      })
    } catch {
      setError('Camera access was denied or is unavailable. You can upload a photo instead.')
    }
  }

  const captureFromCamera = async () => {
    const video = videoRef.current
    if (!video || !video.videoWidth || !video.videoHeight) return

    const size = Math.min(video.videoWidth, video.videoHeight)
    const sx = (video.videoWidth - size) / 2
    const sy = (video.videoHeight - size) / 2

    const canvas = document.createElement('canvas')
    canvas.width = 512
    canvas.height = 512
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    ctx.drawImage(video, sx, sy, size, size, 0, 0, 512, 512)

    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.9))
    stopCamera()
    if (!blob) {
      setError('Could not capture photo from camera.')
      return
    }
    const file = new File([blob], `avatar-${Date.now()}.jpg`, { type: 'image/jpeg' })
    await handleFileUpload(file)
  }

  const handleRemove = async () => {
    setSaving(true)
    setMessage(null)
    setError(null)
    try {
      await removeUserAvatar()
      setMessage('Profile picture removed.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to remove profile picture.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <section
      className={embedded ? 'profile-avatar-embedded' : 'owner-form-card profile-avatar-card'}
      id={embedded ? undefined : 'profile-photo'}
    >
      {!embedded && <h2>{title}</h2>}
      {error && <div className="owner-form-error">{error}</div>}
      {message && <div className="owner-form-success">{message}</div>}

      <div className="profile-avatar-row">
        <div className="profile-avatar-preview">
          {avatarUrl
            ? <img src={avatarUrl} alt={`${displayName} profile`} />
            : <span>{getInitials(displayName)}</span>}
        </div>
        <div className="profile-avatar-actions">
          <p>
            <strong>{displayName}</strong>
            <small>Upload a photo or take one with your camera (PNG, JPG, or WebP, max 5 MB).</small>
          </p>
          <div className="owner-row-actions">
            <button
              type="button"
              className="owner-primary-button"
              disabled={saving || cameraOpen}
              onClick={() => fileInputRef.current?.click()}
            >
              {saving ? 'Uploading…' : 'Upload photo'}
            </button>
            <button
              type="button"
              className="owner-secondary-button"
              disabled={saving || cameraOpen}
              onClick={startCamera}
            >
              Use camera
            </button>
            {avatarUrl && (
              <button
                type="button"
                className="owner-secondary-button"
                disabled={saving || cameraOpen}
                onClick={handleRemove}
              >
                Remove
              </button>
            )}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              handleFileUpload(file)
            }}
          />
          <input
            ref={captureInputRef}
            type="file"
            accept="image/*"
            capture="user"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0]
              event.target.value = ''
              handleFileUpload(file)
            }}
          />
        </div>
      </div>

      {cameraOpen && (
        <div className="profile-camera-panel">
          <video ref={videoRef} autoPlay playsInline muted />
          <div className="owner-row-actions">
            <button
              type="button"
              className="owner-primary-button"
              disabled={!cameraReady || saving}
              onClick={captureFromCamera}
            >
              Capture photo
            </button>
            <button type="button" className="owner-secondary-button" onClick={stopCamera}>
              Cancel
            </button>
          </div>
        </div>
      )}

      <form className="profile-name-form" onSubmit={handleNameSave}>
        <label>
          Full name
          <div className="profile-name-row">
            <input
              required
              type="text"
              placeholder="Enter your full name"
              value={fullNameInput}
              onChange={(event) => setFullNameInput(event.target.value)}
            />
            <button
              type="submit"
              className="owner-primary-button"
              disabled={savingName || !fullNameInput.trim()}
            >
              {savingName ? 'Saving…' : 'Save name'}
            </button>
          </div>
        </label>
      </form>
    </section>
  )
}
