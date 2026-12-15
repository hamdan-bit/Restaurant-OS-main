import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import './GoogleMapPicker.css'

interface GoogleMapPickerProps {
  address: string
  latitude: number | null
  longitude: number | null
  onChange: (next: { address?: string; latitude: number | null; longitude: number | null }) => void
}

interface LeafletLatLng {
  lat: number
  lng: number
}

interface LeafletMap {
  setView: (center: [number, number], zoom: number) => void
  on: (event: string, cb: (e: { latlng: LeafletLatLng }) => void) => void
  remove: () => void
}

interface LeafletMarker {
  setLatLng: (coords: [number, number]) => void
  getLatLng: () => LeafletLatLng
  on: (event: string, cb: () => void) => void
}

interface LeafletGlobal {
  map: (el: HTMLElement, opts?: Record<string, unknown>) => LeafletMap
  tileLayer: (url: string, opts?: Record<string, unknown>) => { addTo: (map: LeafletMap) => void }
  marker: (coords: [number, number], opts?: Record<string, unknown>) => LeafletMarker & { addTo: (map: LeafletMap) => LeafletMarker }
}

interface NominatimResult {
  place_id: number
  display_name: string
  lat: string
  lon: string
}

declare global {
  interface Window {
    L?: LeafletGlobal
  }
}

const LEAFLET_CSS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
const LEAFLET_JS_URL = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.js'
const DEFAULT_CENTER: [number, number] = [0.3476, 32.5825] // Kampala default

let leafletLoadPromise: Promise<LeafletGlobal> | null = null

function loadLeaflet(): Promise<LeafletGlobal> {
  if (window.L) return Promise.resolve(window.L)
  if (leafletLoadPromise) return leafletLoadPromise

  leafletLoadPromise = new Promise((resolve, reject) => {
    if (!document.querySelector('link[data-leaflet-css="true"]')) {
      const link = document.createElement('link')
      link.rel = 'stylesheet'
      link.href = LEAFLET_CSS_URL
      link.dataset.leafletCss = 'true'
      document.head.appendChild(link)
    }

    const existing = document.querySelector<HTMLScriptElement>('script[data-leaflet-loader="true"]')
    if (existing) {
      existing.addEventListener('load', () => {
        if (window.L) resolve(window.L)
        else reject(new Error('Leaflet failed to initialize.'))
      })
      existing.addEventListener('error', () => reject(new Error('Failed to load map library.')))
      return
    }

    const script = document.createElement('script')
    script.src = LEAFLET_JS_URL
    script.async = true
    script.defer = true
    script.dataset.leafletLoader = 'true'
    script.onload = () => {
      if (window.L) resolve(window.L)
      else reject(new Error('Leaflet failed to initialize.'))
    }
    script.onerror = () => reject(new Error('Failed to load map library.'))
    document.head.appendChild(script)
  })

  return leafletLoadPromise
}

async function reverseGeocode(lat: number, lng: number): Promise<string | undefined> {
  try {
    const response = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`,
      { headers: { Accept: 'application/json' } },
    )
    if (!response.ok) return undefined
    const payload = (await response.json()) as { display_name?: string }
    return payload.display_name?.trim() || undefined
  } catch {
    return undefined
  }
}

export default function GoogleMapPicker({ address, latitude, longitude, onChange }: GoogleMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<LeafletMap | null>(null)
  const markerRef = useRef<LeafletMarker | null>(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const [mapReady, setMapReady] = useState(false)
  const [mapError, setMapError] = useState<string | null>(null)
  const [locating, setLocating] = useState(false)
  const [searching, setSearching] = useState(false)
  const [searchQuery, setSearchQuery] = useState(address)
  const [searchResults, setSearchResults] = useState<NominatimResult[]>([])

  useEffect(() => {
    setSearchQuery(address)
  }, [address])

  useEffect(() => {
    let active = true
    loadLeaflet()
      .then(() => {
        if (active) setMapReady(true)
      })
      .catch((err: unknown) => {
        if (active) setMapError(err instanceof Error ? err.message : 'Unable to load interactive map.')
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!mapReady || !mapContainerRef.current || !window.L) return
    const L = window.L
    const hasCoords = latitude != null && longitude != null
    const center: [number, number] = hasCoords ? [latitude, longitude] : DEFAULT_CENTER

    const map = L.map(mapContainerRef.current, {
      center,
      zoom: hasCoords ? 16 : 12,
    })

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map)

    const marker = L.marker(center, { draggable: true }).addTo(map)

    const applyCoords = async (lat: number, lng: number) => {
      const roundedLat = Number(lat.toFixed(6))
      const roundedLng = Number(lng.toFixed(6))
      marker.setLatLng([roundedLat, roundedLng])
      map.setView([roundedLat, roundedLng], 16)
      onChangeRef.current({ latitude: roundedLat, longitude: roundedLng })
      const formatted = await reverseGeocode(roundedLat, roundedLng)
      if (formatted) {
        onChangeRef.current({ address: formatted, latitude: roundedLat, longitude: roundedLng })
      }
    }

    map.on('click', (event) => {
      void applyCoords(event.latlng.lat, event.latlng.lng)
    })

    marker.on('dragend', () => {
      const pos = marker.getLatLng()
      void applyCoords(pos.lat, pos.lng)
    })

    mapRef.current = map
    markerRef.current = marker

    return () => {
      map.remove()
      mapRef.current = null
      markerRef.current = null
    }
  }, [mapReady])

  useEffect(() => {
    if (!mapRef.current || !markerRef.current || latitude == null || longitude == null) return
    markerRef.current.setLatLng([latitude, longitude])
    mapRef.current.setView([latitude, longitude], 16)
  }, [latitude, longitude])

  const handleSearch = async () => {
    const query = searchQuery.trim()
    if (!query || searching) return
    setSearching(true)
    setMapError(null)
    try {
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&q=${encodeURIComponent(query)}`,
        { headers: { Accept: 'application/json' } },
      )
      if (!response.ok) throw new Error('Address search failed. Please try again.')
      const results = (await response.json()) as NominatimResult[]
      setSearchResults(results)
      if (results.length === 0) {
        setMapError('No matching location found. Try a broader area or click the map directly.')
      } else if (results.length === 1) {
        selectSearchResult(results[0])
      }
    } catch (err: unknown) {
      setMapError(err instanceof Error ? err.message : 'Unable to search address.')
    } finally {
      setSearching(false)
    }
  }

  const selectSearchResult = (item: NominatimResult) => {
    const lat = Number(Number(item.lat).toFixed(6))
    const lng = Number(Number(item.lon).toFixed(6))
    setSearchResults([])
    setMapError(null)
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([lat, lng])
      mapRef.current.setView([lat, lng], 16)
    }
    onChangeRef.current({
      address: item.display_name,
      latitude: lat,
      longitude: lng,
    })
  }

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void handleSearch()
    }
  }

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setMapError('Geolocation is not supported by this browser.')
      return
    }
    setLocating(true)
    setMapError(null)
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const lat = Number(position.coords.latitude.toFixed(6))
        const lng = Number(position.coords.longitude.toFixed(6))
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([lat, lng])
          mapRef.current.setView([lat, lng], 16)
        }
        onChangeRef.current({ latitude: lat, longitude: lng })
        const formatted = await reverseGeocode(lat, lng)
        if (formatted) {
          onChangeRef.current({ address: formatted, latitude: lat, longitude: lng })
        }
        setLocating(false)
      },
      (geoError) => {
        setMapError(geoError.message || 'Unable to access your current location.')
        setLocating(false)
      },
      { enableHighAccuracy: true, timeout: 10000 },
    )
  }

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

      <div className="gmap-search-row">
        <input
          type="text"
          className="gmap-search-input"
          placeholder="Search street, area, or landmark (e.g. Acacia Avenue, Kampala)…"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
        />
        <button
          type="button"
          className="owner-secondary-button"
          onClick={() => void handleSearch()}
          disabled={searching || !searchQuery.trim()}
        >
          {searching ? 'Searching…' : 'Search'}
        </button>
      </div>

      {searchResults.length > 1 && (
        <ul className="gmap-search-results" role="listbox" aria-label="Matching locations">
          {searchResults.map((item) => (
            <li key={item.place_id}>
              <button type="button" onClick={() => selectSearchResult(item)}>
                {item.display_name}
              </button>
            </li>
          ))}
        </ul>
      )}

      {mapError && <p className="gmap-note">{mapError}</p>}

      {mapReady ? (
        <div ref={mapContainerRef} className="gmap-canvas" aria-label="OpenStreetMap location picker" />
      ) : (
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
      )}

      {latitude != null && longitude != null && (
        <div className="gmap-coords-badge">
          <span>Pinned at <code>{latitude.toFixed(6)}, {longitude.toFixed(6)}</code></span>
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
