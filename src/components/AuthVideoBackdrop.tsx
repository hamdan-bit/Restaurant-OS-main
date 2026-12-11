import './AuthVideoBackdrop.css'

export default function AuthVideoBackdrop() {
  return (
    <div className="auth-video-backdrop" aria-hidden="true">
      <video
        autoPlay
        muted
        loop
        playsInline
        preload="auto"
      >
        <source src="/videos/auth-restaurant-bg.mp4" type="video/mp4" />
      </video>
    </div>
  )
}
