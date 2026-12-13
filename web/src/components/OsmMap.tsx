import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import 'maplibre-gl/dist/maplibre-gl.css';

maplibregl.setWorkerUrl(maplibreWorkerUrl);
import { useI18n } from '../i18n';
import { Link } from '../router';
import type { Place } from '../types';

const OPENFREEMAP_LIBERTY_STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const SAIGON_CENTER: [number, number] = [106.7009, 10.7769];

export type MapMarkerTone = 'default' | 'active' | 'pinned' | 'removed' | 'danger' | 'start';

export interface MapMarkerItem {
  id: string;
  lat: number;
  lon: number;
  label?: string;
  title: string;
  subtitle?: string;
  href?: string;
  tone?: MapMarkerTone;
}

interface OsmMapProps {
  places?: Place[];
  markers?: MapMarkerItem[];
  routeCoordinates?: [number, number][]; // [lon, lat][]
  selectedId?: string | null;
  onSelectPlace?: (place: Place) => void;
  onSelectMarker?: (id: string) => void;
  singlePin?: boolean;
  height?: number;
  style?: CSSProperties;
  ariaLabel: string;
}

const ROUTE_SOURCE_ID = 'atp-route-source';
const ROUTE_LAYER_ID = 'atp-route-layer';

export function OsmMap({
  places,
  markers: explicitMarkers,
  routeCoordinates,
  selectedId,
  onSelectPlace,
  onSelectMarker,
  singlePin = false,
  height = 560,
  style,
  ariaLabel,
}: OsmMapProps) {
  const { t, locale } = useI18n();
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const mapMarkersRef = useRef<maplibregl.Marker[]>([]);
  const [mapReady, setMapReady] = useState(false);
  const [activeCardId, setActiveCardId] = useState<string | null>(selectedId ?? null);

  const items = useMemo<MapMarkerItem[]>(() => {
    if (explicitMarkers) {
      return explicitMarkers.filter(
        (m) => Number.isFinite(m.lat) && Number.isFinite(m.lon) && m.lat !== 0 && m.lon !== 0,
      );
    }
    return (places ?? [])
      .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon) && p.lat !== 0 && p.lon !== 0)
      .map((p, idx) => ({
        id: p.id,
        lat: p.lat,
        lon: p.lon,
        label: singlePin ? '' : String(idx + 1),
        title: locale === 'en' && p.name_en ? p.name_en : p.name,
        subtitle: p.district,
        href: `/places/${encodeURIComponent(p.id)}`,
        tone: 'default' as MapMarkerTone,
      }));
  }, [explicitMarkers, places, singlePin, locale]);

  useEffect(() => {
    if (selectedId !== undefined) {
      setActiveCardId(selectedId);
    }
  }, [selectedId]);

  const selectedItem = useMemo(() => {
    if (singlePin) return null;
    if (activeCardId) {
      return items.find((m) => m.id === activeCardId) ?? null;
    }
    return null;
  }, [items, activeCardId, singlePin]);

  const placeById = useMemo(() => {
    const map = new Map<string, Place>();
    for (const p of places ?? []) map.set(p.id, p);
    return map;
  }, [places]);

  // Initialize MapLibre GL JS with OpenFreeMap Liberty style once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const first = items[0];
    const initialCenter: [number, number] = first ? [first.lon, first.lat] : SAIGON_CENTER;

    const map = new maplibregl.Map({
      container: el,
      style: OPENFREEMAP_LIBERTY_STYLE,
      center: initialCenter,
      zoom: singlePin ? 15.2 : 13,
      attributionControl: false,
      cooperativeGestures: false,
    });

    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      setMapReady(true);
    });

    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });
    resizeObserver.observe(el);

    return () => {
      resizeObserver.disconnect();
      for (const m of mapMarkersRef.current) m.remove();
      mapMarkersRef.current = [];
      map.remove();
      mapRef.current = null;
      setMapReady(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update markers & bounds when items or selectedId change
  const itemsSignature = useMemo(
    () => items.map((m) => `${m.id}:${m.lat.toFixed(4)},${m.lon.toFixed(4)}`).join('|'),
    [items],
  );
  const lastFittedSigRef = useRef<string>('');

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    for (const m of mapMarkersRef.current) m.remove();
    mapMarkersRef.current = [];

    for (const item of items) {
      const isSelected = !singlePin && activeCardId === item.id;
      const effectiveTone: MapMarkerTone = isSelected
        ? 'active'
        : singlePin
          ? 'active'
          : (item.tone ?? 'default');

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ofm-marker ofm-marker--${effectiveTone}${singlePin ? ' ofm-marker--single' : ''}`;
      btn.setAttribute('aria-label', item.label ? `${item.label}. ${item.title}` : item.title);
      btn.title = item.title;
      btn.textContent = item.label ?? '';

      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        setActiveCardId(item.id);
        onSelectMarker?.(item.id);
        const placeObj = placeById.get(item.id);
        if (placeObj && onSelectPlace) {
          onSelectPlace(placeObj);
        }
      });

      const marker = new maplibregl.Marker({ element: btn, anchor: 'center' })
        .setLngLat([item.lon, item.lat])
        .addTo(map);
      if (isSelected) {
        marker.getElement().style.zIndex = '10';
      }
      mapMarkersRef.current.push(marker);
    }

    // Fit bounds only when the marker set itself changes (not on every hover/select)
    if (items.length > 0 && lastFittedSigRef.current !== itemsSignature) {
      lastFittedSigRef.current = itemsSignature;
      if (items.length === 1) {
        map.jumpTo({
          center: [items[0].lon, items[0].lat],
          zoom: singlePin ? 15.4 : 14.5,
        });
      } else {
        const bounds = new maplibregl.LngLatBounds();
        for (const it of items) {
          bounds.extend([it.lon, it.lat]);
        }
        map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 400 });
      }
    }
  }, [items, itemsSignature, activeCardId, singlePin, onSelectMarker, onSelectPlace, placeById]);

  // Smoothly pan to selected marker when selectedId changes externally
  useEffect(() => {
    const map = mapRef.current;
    if (!map || singlePin || !selectedId) return;
    const target = items.find((m) => m.id === selectedId);
    if (!target) return;
    const bounds = map.getBounds();
    if (!bounds.contains([target.lon, target.lat])) {
      map.easeTo({ center: [target.lon, target.lat], duration: 350 });
    }
  }, [selectedId, items, singlePin]);

  // Draw optional GeoJSON route line between stops
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;

    const coords = routeCoordinates ?? [];
    const data: GeoJSON.Feature<GeoJSON.LineString> = {
      type: 'Feature',
      properties: {},
      geometry: {
        type: 'LineString',
        coordinates: coords.length >= 2 ? coords : [],
      },
    };

    const existing = map.getSource(ROUTE_SOURCE_ID) as maplibregl.GeoJSONSource | undefined;
    if (existing) {
      existing.setData(data);
    } else if (coords.length >= 2) {
      map.addSource(ROUTE_SOURCE_ID, { type: 'geojson', data });
      map.addLayer({
        id: ROUTE_LAYER_ID,
        type: 'line',
        source: ROUTE_SOURCE_ID,
        layout: {
          'line-join': 'round',
          'line-cap': 'round',
        },
        paint: {
          'line-color': '#1F5C46',
          'line-width': 3.5,
          'line-dasharray': [2, 1.5],
          'line-opacity': 0.85,
        },
      });
    }
  }, [routeCoordinates, mapReady]);

  const firstCoord = items[0];
  const osmLink = firstCoord
    ? `https://www.openstreetmap.org/?mlat=${firstCoord.lat.toFixed(5)}&mlon=${firstCoord.lon.toFixed(5)}#map=15/${firstCoord.lat.toFixed(5)}/${firstCoord.lon.toFixed(5)}`
    : 'https://www.openstreetmap.org/copyright';

  return (
    <div
      className="osm-map"
      role="region"
      aria-label={ariaLabel}
      style={{ height, ...style }}
    >
      <div
        ref={containerRef}
        style={{ width: '100%', height: '100%' }}
      />

      {/* Selected place floating card */}
      {selectedItem && (
        <div className="ofm-popup-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.35 }}>
                {selectedItem.title}
              </div>
              {selectedItem.subtitle && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  {selectedItem.subtitle}
                </div>
              )}
              {selectedItem.href && (
                <Link
                  to={selectedItem.href}
                  style={{
                    display: 'inline-block',
                    marginTop: 6,
                    fontSize: 13,
                    fontWeight: 600,
                    textDecoration: 'none',
                  }}
                >
                  {t.viewDetailArrow}
                </Link>
              )}
            </div>
            <button
              type="button"
              aria-label={t.close}
              onClick={() => setActiveCardId(null)}
              style={{
                border: 0,
                background: 'transparent',
                color: 'var(--text-muted)',
                fontSize: 16,
                lineHeight: 1,
                padding: '2px 4px',
              }}
            >
              ×
            </button>
          </div>
        </div>
      )}

      {/* Mandatory OpenFreeMap + OpenStreetMap attribution */}
      <span className="osm-attribution">
        <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
          OpenFreeMap
        </a>{' '}
        · {t.mapAttribution}{' '}
        <a href={osmLink} target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>
      </span>
    </div>
  );
}
