import './AuthCardSteamBackdrop.css'

export default function AuthCardSteamBackdrop() {
  return (
    <div className="auth-card-steam" aria-hidden="true">
      <video
        className="auth-card-steam-video"
        src="/videos/auth-card-steam.mp4"
        autoPlay
        loop
        muted
        playsInline
        preload="auto"
      />
      <div className="auth-card-steam-scrim" />
    </div>
  )
}
