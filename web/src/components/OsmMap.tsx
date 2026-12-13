import { useMemo, useState, type CSSProperties } from 'react';
import { useI18n } from '../i18n';
import { Link } from '../router';
import type { Place } from '../types';

function latLonToWorld(lat: number, lon: number, zoom: number): { x: number; y: number } {
  const n = Math.pow(2, zoom);
  const x = ((lon + 180) / 360) * n * 256;
  const latRad = (lat * Math.PI) / 180;
  const y =
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n * 256;
  return { x, y };
}

function chooseZoomAndCenter(places: { lat: number; lon: number }[], width: number, height: number) {
  if (places.length === 0) {
    return { lat: 10.7769, lon: 106.7009, zoom: 13 };
  }
  if (places.length === 1) {
    return { lat: places[0].lat, lon: places[0].lon, zoom: 15 };
  }
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLon = Infinity;
  let maxLon = -Infinity;
  for (const p of places) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lon < minLon) minLon = p.lon;
    if (p.lon > maxLon) maxLon = p.lon;
  }
  const centerLat = (minLat + maxLat) / 2;
  const centerLon = (minLon + maxLon) / 2;

  for (let z = 15; z >= 11; z -= 1) {
    const tl = latLonToWorld(maxLat, minLon, z);
    const br = latLonToWorld(minLat, maxLon, z);
    if (br.x - tl.x <= width * 0.78 && br.y - tl.y <= height * 0.72) {
      return { lat: centerLat, lon: centerLon, zoom: z };
    }
  }
  return { lat: centerLat, lon: centerLon, zoom: 11 };
}

interface OsmMapProps {
  places: Place[];
  selectedId?: string | null;
  onSelectPlace?: (place: Place) => void;
  singlePin?: boolean;
  height?: number;
  style?: CSSProperties;
  ariaLabel: string;
}

export function OsmMap({
  places,
  selectedId,
  onSelectPlace,
  singlePin = false,
  height = 560,
  style,
  ariaLabel,
}: OsmMapProps) {
  const { t, locale } = useI18n();
  const [tilesFailed, setTilesFailed] = useState(false);

  const viewW = singlePin ? 480 : 540;
  const viewH = height;

  const { center, zoom, tiles, pins } = useMemo(() => {
    const valid = places.filter(
      (p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.lat !== 0 && p.lon !== 0,
    );
    const fit = chooseZoomAndCenter(valid, viewW, viewH);
    const centerWorld = latLonToWorld(fit.lat, fit.lon, fit.zoom);
    const leftWorld = centerWorld.x - viewW / 2;
    const topWorld = centerWorld.y - viewH / 2;

    const minTx = Math.floor(leftWorld / 256);
    const maxTx = Math.floor((leftWorld + viewW) / 256);
    const minTy = Math.floor(topWorld / 256);
    const maxTy = Math.floor((topWorld + viewH) / 256);
    const maxTileIdx = Math.pow(2, fit.zoom) - 1;

    const tileList: { tx: number; ty: number; left: number; top: number; url: string }[] = [];
    for (let tx = minTx; tx <= maxTx; tx += 1) {
      for (let ty = minTy; ty <= maxTy; ty += 1) {
        if (ty < 0 || ty > maxTileIdx) continue;
        const wrappedX = ((tx % (maxTileIdx + 1)) + (maxTileIdx + 1)) % (maxTileIdx + 1);
        tileList.push({
          tx,
          ty,
          left: tx * 256 - leftWorld,
          top: ty * 256 - topWorld,
          url: `https://tile.openstreetmap.org/${fit.zoom}/${wrappedX}/${ty}.png`,
        });
      }
    }

    const pinList = valid.slice(0, 40).map((place, idx) => {
      const w = latLonToWorld(place.lat, place.lon, fit.zoom);
      const px = ((w.x - leftWorld) / viewW) * 100;
      const py = ((w.y - topWorld) / viewH) * 100;
      return {
        place,
        index: idx + 1,
        leftPct: Math.max(5, Math.min(95, px)),
        topPct: Math.max(8, Math.min(90, py)),
      };
    });

    return { center: fit, zoom: fit.zoom, tiles: tileList, pins: pinList };
  }, [places, viewW, viewH]);

  const selectedPin = pins.find((p) => p.place.id === selectedId) ?? (!singlePin ? pins[0] : undefined);

  return (
    <div
      className="osm-map"
      role="region"
      aria-label={ariaLabel}
      style={{ height, ...style }}
    >
      {/* Stylized warm Saigon SVG base (always sits underneath as instant placeholder & offline fallback) */}
      <svg
        viewBox="0 0 500 560"
        preserveAspectRatio="xMidYMid slice"
        width="100%"
        height="100%"
        aria-hidden="true"
        style={{ position: 'absolute', inset: 0, display: 'block' }}
      >
        <rect width="500" height="560" fill="#EFE8D8" />
        <path
          d="M400 -20 C 450 120, 520 220, 480 340 S 520 520, 560 580"
          fill="none"
          stroke="#C9DCE3"
          strokeWidth="40"
        />
        <g stroke="#FFFFFF" strokeWidth="8" fill="none">
          <path d="M-20 160 L 520 110" />
          <path d="M-20 400 L 520 320" />
          <path d="M130 -20 L 190 580" />
          <path d="M310 -20 L 340 580" />
        </g>
        <rect x="140" y="300" width="80" height="64" rx="10" fill="#D6E3CF" />
      </svg>

      {/* Real OpenStreetMap tiles layered softly on top */}
      {!tilesFailed && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            width: viewW,
            height: viewH,
            transform: 'translate(-50%, -50%)',
            opacity: 0.92,
            filter: 'sepia(14%) saturate(88%) brightness(101%)',
          }}
        >
          {tiles.map((tile) => (
            <img
              key={`${zoom}-${tile.tx}-${tile.ty}`}
              src={tile.url}
              alt=""
              loading="lazy"
              className="osm-map-tile"
              style={{ left: tile.left, top: tile.top }}
              onError={() => setTilesFailed(true)}
            />
          ))}
        </div>
      )}

      {/* Pins */}
      {singlePin ? (
        <span
          aria-hidden="true"
          style={{
            position: 'absolute',
            left: '50%',
            top: '50%',
            transform: 'translate(-50%, -50%)',
            width: 24,
            height: 24,
            borderRadius: '50%',
            background: 'var(--green)',
            border: '3px solid #FFFFFF',
            boxShadow: '0 2px 8px rgba(28,36,32,.3)',
            zIndex: 3,
          }}
        />
      ) : (
        pins.map((pin) => {
          const isSelected = selectedPin?.place.id === pin.place.id;
          return (
            <button
              key={pin.place.id}
              type="button"
              aria-label={`${pin.index}. ${pin.place.name}`}
              onClick={() => onSelectPlace?.(pin.place)}
              style={{
                position: 'absolute',
                left: `${pin.leftPct}%`,
                top: `${pin.topPct}%`,
                transform: 'translate(-50%, -50%)',
                width: isSelected ? 34 : 28,
                height: isSelected ? 34 : 28,
                borderRadius: '50%',
                background: isSelected ? 'var(--green)' : 'var(--text)',
                color: '#FFFFFF',
                fontSize: 12,
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '2px solid #FFFFFF',
                boxShadow: '0 2px 6px rgba(28,36,32,.25)',
                zIndex: isSelected ? 4 : 2,
                padding: 0,
              }}
            >
              {pin.index}
            </button>
          );
        })
      )}

      {/* Selected place popup card in multi-pin mode */}
      {!singlePin && selectedPin && (
        <div
          style={{
            position: 'absolute',
            left: `clamp(12px, calc(${selectedPin.leftPct}% - 100px), calc(100% - 224px))`,
            top:
              selectedPin.topPct > 68
                ? `calc(${selectedPin.topPct}% - 96px)`
                : `calc(${selectedPin.topPct}% + 22px)`,
            width: 212,
            background: '#FFFFFF',
            borderRadius: 12,
            boxShadow: '0 6px 18px rgba(28,36,32,.18)',
            border: '1px solid var(--line-card)',
            padding: '10px 12px',
            zIndex: 5,
          }}
        >
          <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
            {locale === 'en' && selectedPin.place.name_en
              ? selectedPin.place.name_en
              : selectedPin.place.name}
          </div>
          <Link
            to={`/places/${encodeURIComponent(selectedPin.place.id)}`}
            style={{
              display: 'inline-block',
              marginTop: 4,
              fontSize: 13,
              fontWeight: 600,
              textDecoration: 'none',
            }}
          >
            {t.viewDetail}
          </Link>
        </div>
      )}

      {/* Mandatory OpenStreetMap attribution */}
      <span className="osm-attribution">
        {t.mapAttribution}{' '}
        <a
          href={`https://www.openstreetmap.org/?mlat=${center.lat.toFixed(5)}&mlon=${center.lon.toFixed(5)}#map=${zoom}/${center.lat.toFixed(5)}/${center.lon.toFixed(5)}`}
          target="_blank"
          rel="noreferrer"
        >
          OpenStreetMap
        </a>
      </span>
    </div>
  );
}
