import { useEffect, useRef, useState } from 'react'
import './GoogleMapPicker.css'

interface GoogleMapPickerProps {
  address: string
  latitude: number | null
  longitude: number | null
  onChange: (next: { address?: string; latitude: number | null; longitude: number | null }) => void
}

interface LatLngLiteral {
  lat: number
  lng: number
}

interface GoogleMapsApi {
  maps: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
      setCenter: (pos: LatLngLiteral) => void
      setZoom: (zoom: number) => void
      addListener: (event: string, cb: (e: { latLng?: { lat: () => number; lng: () => number } }) => void) => void
    }
    Marker: new (opts: Record<string, unknown>) => {
      setPosition: (pos: LatLngLiteral) => void
      addListener: (event: string, cb: () => void) => void
      getPosition: () => { lat: () => number; lng: () => number } | null
    }
    Geocoder: new () => {
      geocode: (
        req: { location: LatLngLiteral },
        cb: (results: Array<{ formatted_address?: string }> | null, status: string) => void,
      ) => void
    }
    places?: {
      Autocomplete: new (input: HTMLInputElement, opts?: Record<string, unknown>) => {
        addListener: (event: string, cb: () => void) => void
        getPlace: () => {
          formatted_address?: string
          name?: string
          geometry?: { location?: { lat: () => number; lng: () => number } }
        }
      }
    }
  }
}

declare global {
  interface Window {
    google?: GoogleMapsApi
  }
}

let mapsLoadPromise: Promise<GoogleMapsApi> | null = null

function loadGoogleMaps(apiKey: string): Promise<GoogleMapsApi> {
  if (window.google?.maps) return Promise.resolve(window.google)
  if (mapsLoadPromise) return mapsLoadPromise

  mapsLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-google-maps-loader="true"]')
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.google?.maps) resolve(window.google)
        else reject(new Error('Google Maps failed to initialize.'))
      })
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Maps script.')))
      return
    }

    const script = document.createElement('script')
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`
    script.async = true
    script.defer = true
    script.dataset.googleMapsLoader = 'true'
    script.onload = () => {
      if (window.google?.maps) resolve(window.google)
      else reject(new Error('Google Maps failed to initialize.'))
    }
    script.onerror = () => reject(new Error('Failed to load Google Maps script.'))
    document.head.appendChild(script)
  })

  return mapsLoadPromise
}

const DEFAULT_CENTER: LatLngLiteral = { lat: 0.3476, lng: 32.5825 } // Kampala default

export default function GoogleMapPicker({ address, latitude, longitude, onChange }: GoogleMapPickerProps) {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() || ''
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const searchInputRef = useRef<HTMLInputElement | null>(null)
  const mapRef = useRef<InstanceType<GoogleMapsApi['maps']['Map']> | null>(null)
  const markerRef = useRef<InstanceType<GoogleMapsApi['maps']['Marker']> | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const [mapsReady, setMapsReady] = useState(false)
  const [mapsError, setMapsError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)

  useEffect(() => {
    if (!apiKey) return
    let active = true
    loadGoogleMaps(apiKey)
      .then(() => {
        if (active) setMapsReady(true)
      })
      .catch((err: unknown) => {
        if (active) setMapsError(err instanceof Error ? err.message : 'Unable to load Google Maps.')
      })
    return () => {
      active = false
    }
  }, [apiKey])

  useEffect(() => {
    if (!mapsReady || !mapContainerRef.current || !window.google?.maps) return
    const gmaps = window.google.maps
    const center: LatLngLiteral =
      latitude != null && longitude != null ? { lat: latitude, lng: longitude } : DEFAULT_CENTER

    const map = new gmaps.Map(mapContainerRef.current, {
      center,
      zoom: latitude != null && longitude != null ? 16 : 12,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: false,
    })

    const marker = new gmaps.Marker({
      position: center,
      map,
      draggable: true,
      title: 'Drag to set restaurant location',
    })

    const geocoder = new gmaps.Geocoder()

    const applyCoords = (lat: number, lng: number) => {
      const roundedLat = Number(lat.toFixed(6))
      const roundedLng = Number(lng.toFixed(6))
      marker.setPosition({ lat: roundedLat, lng: roundedLng })
      map.setCenter({ lat: roundedLat, lng: roundedLng })
      geocoder.geocode({ location: { lat: roundedLat, lng: roundedLng } }, (results, status) => {
        const formatted = status === 'OK' && results?.[0]?.formatted_address ? results[0].formatted_address : undefined
        onChangeRef.current({
          ...(formatted ? { address: formatted } : {}),
          latitude: roundedLat,
          longitude: roundedLng,
        })
      })
    }

    map.addListener('click', (event) => {
      if (!event.latLng) return
      applyCoords(event.latLng.lat(), event.latLng.lng())
    })

    marker.addListener('dragend', () => {
      const pos = marker.getPosition()
      if (!pos) return
      applyCoords(pos.lat(), pos.lng())
    })

    if (searchInputRef.current && gmaps.places?.Autocomplete) {
      const autocomplete = new gmaps.places.Autocomplete(searchInputRef.current, {
        fields: ['formatted_address', 'geometry', 'name'],
      })
      autocomplete.addListener('place_changed', () => {
        const place = autocomplete.getPlace()
        const loc = place.geometry?.location
        if (!loc) return
        const lat = Number(loc.lat().toFixed(6))
        const lng = Number(loc.lng().toFixed(6))
        marker.setPosition({ lat, lng })
        map.setCenter({ lat, lng })
        map.setZoom(16)
        onChangeRef.current({
          address: place.formatted_address || place.name || undefined,
          latitude: lat,
          longitude: lng,
        })
      })
    }

    mapRef.current = map
    markerRef.current = marker
  }, [mapsReady])

  useEffect(() => {
    if (!mapRef.current || !markerRef.current || latitude == null || longitude == null) return
    const pos = { lat: latitude, lng: longitude }
    markerRef.current.setPosition(pos)
    mapRef.current.setCenter(pos)
  }, [latitude, longitude])

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMapsError('Geolocation is not supported by this browser.')
      return
    }
    setLocating(true)
    setMapsError(null)
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = Number(position.coords.latitude.toFixed(6))
        const lng = Number(position.coords.longitude.toFixed(6))
        if (mapRef.current && markerRef.current && window.google?.maps) {
          markerRef.current.setPosition({ lat, lng })
          mapRef.current.setCenter({ lat, lng })
          mapRef.current.setZoom(16)
          const geocoder = new window.google.maps.Geocoder()
          geocoder.geocode({ location: { lat, lng } }, (results, status) => {
            const formatted = status === 'OK' && results?.[0]?.formatted_address ? results[0].formatted_address : undefined
            onChangeRef.current({
              ...(formatted ? { address: formatted } : {}),
              latitude: lat,
              longitude: lng,
            })
            setLocating(false)
          })
        } else {
          onChangeRef.current({ latitude: lat, longitude: lng })
          setLocating(false)
        }
      },
      (geoError) => {
        setMapsError(geoError.message || 'Unable to access your current location.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

  const embedQuery =
    latitude != null && longitude != null
      ? `${latitude},${longitude}`
      : address.trim()

  return (
    <div className="gmap-picker">
      <div className="gmap-picker-header">
        <div>
          <strong>Restaurant map pin</strong>
          <small>Search your address, click the map, or drag the pin to set exact delivery &amp; directions coordinates.</small>
        </div>
        <div className="gmap-picker-actions">
          <button type="button" className="owner-secondary-button" onClick={handleUseCurrentLocation} disabled={locating}>
            {locating ? 'Locating…' : 'Use my location'}
          </button>
          {(latitude != null || longitude != null) && (
            <button
              type="button"
              className="owner-secondary-button"
              onClick={() => onChange({ latitude: null, longitude: null })}
            >
              Clear pin
            </button>
          )}
        </div>
      </div>

      {apiKey && !mapsError ? (
        <>
          <input
            ref={searchInputRef}
            type="text"
            className="gmap-search-input"
            placeholder="Search Google Maps for your restaurant address or landmark…"
            defaultValue={address}
          />
          <div ref={mapContainerRef} className="gmap-canvas" aria-label="Google Maps location picker" />
        </>
      ) : (
        <div className="gmap-fallback">
          {mapsError && <p className="gmap-note">{mapsError}</p>}
          {!apiKey && (
            <p className="gmap-note">
              Add <code>VITE_GOOGLE_MAPS_API_KEY</code> to your environment variables to enable interactive Places search and pin dragging.
            </p>
          )}
          <div className="gmap-coords-row">
            <label>
              Latitude
              <input
                type="number"
                step="any"
                placeholder="e.g. 0.347596"
                value={latitude ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim()
                  onChange({ latitude: val === '' ? null : Number(val), longitude })
                }}
              />
            </label>
            <label>
              Longitude
              <input
                type="number"
                step="any"
                placeholder="e.g. 32.582520"
                value={longitude ?? ''}
                onChange={(e) => {
                  const val = e.target.value.trim()
                  onChange({ latitude, longitude: val === '' ? null : Number(val) })
                }}
              />
            </label>
          </div>
          {embedQuery && (
            <iframe
              title="Restaurant location preview"
              className="gmap-embed-frame"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={`https://maps.google.com/maps?q=${encodeURIComponent(embedQuery)}&z=15&output=embed`}
            />
          )}
        </div>
      )}

      {latitude != null && longitude != null && (
        <div className="gmap-coords-badge">
          Pinned at <code>{latitude.toFixed(6)}, {longitude.toFixed(6)}</code>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${latitude},${longitude}`}
            target="_blank"
            rel="noreferrer"
          >
            Open in Google Maps ↗
          </a>
        </div>
      )}
    </div>
  )
}
