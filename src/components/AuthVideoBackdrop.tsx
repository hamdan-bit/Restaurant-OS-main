import './AuthVideoBackdrop.css'

const BACKDROP_IMAGES = [
  '/images/auth-kitchen-pass.jpg',
  '/images/auth-table-service.jpg',
  '/images/auth-dining-room.jpg',
]

export default function AuthVideoBackdrop() {
  return (
    <div className="auth-video-backdrop" aria-hidden="true">
      {BACKDROP_IMAGES.map((src, index) => (
        <div
          key={src}
          className={`auth-backdrop-slide auth-backdrop-slide--${index + 1}`}
          style={{ backgroundImage: `url(${src})` }}
        />
      ))}
    </div>
  )
}
