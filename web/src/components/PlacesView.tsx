import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ApiError, getPlaceDetail, searchPlaces } from '../api';
import { formatVnd } from '../storage';
import type { Place, PlaceDetailResponse } from '../types';

const WEEKDAYS = [
  { value: '', label: 'Any weekday' },
  { value: 'mon', label: 'Monday' },
  { value: 'tue', label: 'Tuesday' },
  { value: 'wed', label: 'Wednesday' },
  { value: 'thu', label: 'Thursday' },
  { value: 'fri', label: 'Friday' },
  { value: 'sat', label: 'Saturday' },
  { value: 'sun', label: 'Sunday' },
];

interface PlacesViewProps {
  selectedPlaceId: string | null;
  onNavigate: (path: string) => void;
}

function summarizeHours(hours: Record<string, [string, string][]> | undefined): string {
  if (!hours) return 'Hours unknown';
  const mon = hours.mon ?? [];
  const sun = hours.sun ?? [];
  const fmt = (p: [string, string][]) =>
    p.length === 0 ? 'closed' : p.map(([o, c]) => `${o}-${c}`).join(', ');
  return `Mon ${fmt(mon)} · Sun ${fmt(sun)}`;
}

export function PlacesView({ selectedPlaceId, onNavigate }: PlacesViewProps) {
  const [allPlaces, setAllPlaces] = useState<Place[]>([]);
  const [results, setResults] = useState<Place[]>([]);
  const [category, setCategory] = useState('');
  const [district, setDistrict] = useState('');
  const [priceLevel, setPriceLevel] = useState('');
  const [weekday, setWeekday] = useState('');
  const [time, setTime] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [detail, setDetail] = useState<PlaceDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    searchPlaces({})
      .then((res) => {
        if (!active) return;
        setAllPlaces(res.places);
        setResults(res.places);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof ApiError ? err.message : 'Could not load places.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!selectedPlaceId) {
      setDetail(null);
      return;
    }
    let active = true;
    setDetailLoading(true);
    setError(null);
    getPlaceDetail(selectedPlaceId)
      .then((res) => {
        if (active) setDetail(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof ApiError ? err.message : 'Could not load place detail.');
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => {
      active = false;
    };
  }, [selectedPlaceId]);

  const categories = useMemo(
    () => Array.from(new Set(allPlaces.map((p) => p.category))).sort(),
    [allPlaces],
  );
  const districts = useMemo(
    () => Array.from(new Set(allPlaces.map((p) => p.district))).sort(),
    [allPlaces],
  );

  async function handleSearch(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if ((weekday && !time) || (!weekday && time)) {
      setError('Select both a weekday and a time (HH:MM ICT) to filter by opening hours.');
      return;
    }
    setLoading(true);
    try {
      const res = await searchPlaces({
        category: category || undefined,
        district: district || undefined,
        price_level: priceLevel || undefined,
        weekday: weekday || undefined,
        time: time || undefined,
      });
      setResults(res.places);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Search failed.');
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setCategory('');
    setDistrict('');
    setPriceLevel('');
    setWeekday('');
    setTime('');
    setError(null);
    setResults(allPlaces);
  }

  if (selectedPlaceId) {
    return (
      <div>
        <p className="no-print" style={{ marginTop: 0 }}>
          <button type="button" className="btn-secondary" onClick={() => onNavigate('/places')}>
            Back to Places
          </button>
        </p>
        {error && (
          <div className="alert-red" role="alert">
            {error}
          </div>
        )}
        {detailLoading && <p className="muted">Loading place record...</p>}
        {detail && (
          <div>
            <section className="sheet">
              <p className="section-label">
                {detail.place.id} · {detail.place.category} · {detail.place.district} ·{' '}
                {detail.place.indoor_outdoor}
              </p>
              <h1>{detail.place.name}</h1>
              {detail.place.name_en && (
                <p className="muted" style={{ marginTop: 0 }}>
                  {detail.place.name_en}
                </p>
              )}
              <p>{detail.place.description}</p>
              <p className="muted">
                <strong>Address:</strong> {detail.place.address} ·{' '}
                <strong>Price tier:</strong> {'$'.repeat(Math.max(1, detail.place.price_level))} ·{' '}
                <strong>Typical visit:</strong>{' '}
                <span className="mono">{detail.place.typical_duration_min} min</span> ·{' '}
                <strong>Entry ticket:</strong>{' '}
                <span className="mono">
                  {detail.place.ticket_price_vnd === null
                    ? 'Unknown'
                    : detail.place.ticket_price_vnd === 0
                      ? '0 VND (Free)'
                      : formatVnd(detail.place.ticket_price_vnd)}
                </span>
              </p>
            </section>

            <div className="split-2">
              <section>
                <h3>Menu &amp; Checked Prices</h3>
                <p className="muted" style={{ marginTop: 0 }}>
                  Menu prices are the only cost (including admission tickets listed as{' '}
                  <span className="mono">ticket</span>).
                </p>
                {detail.menu.length === 0 ? (
                  <p className="muted">No menu items listed.</p>
                ) : (
                  <table>
                    <thead>
                      <tr>
                        <th>ID</th>
                        <th>Item</th>
                        <th>Kind</th>
                        <th className="num">Price</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.menu.map((item) => (
                        <tr key={item.item_id}>
                          <td className="mono muted">{item.item_id}</td>
                          <td>{item.name}</td>
                          <td className="mono muted">{item.kind}</td>
                          <td className="num">
                            {item.price_vnd === null ? 'Unknown' : formatVnd(item.price_vnd)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>

              <section>
                <h3>Opening Hours (ICT)</h3>
                <table>
                  <thead>
                    <tr>
                      <th>Day</th>
                      <th>Periods</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => {
                      const periods = detail.place.opening_hours?.[d] ?? [];
                      return (
                        <tr key={d}>
                          <td className="mono" style={{ textTransform: 'uppercase', width: 64 }}>
                            {d}
                          </td>
                          <td className="mono">
                            {periods.length === 0
                              ? 'Closed'
                              : periods.map(([o, c]) => `${o}-${c}`).join(', ')}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {detail.place.opening_hours_note && (
                  <p className="muted" style={{ marginTop: 8 }}>
                    Note: {detail.place.opening_hours_note}
                  </p>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <section className="sheet">
        <p className="section-label">shared catalog · ho chi minh city</p>
        <h1>Checked Places ({results.length})</h1>
        {error && (
          <div className="alert-red" role="alert">
            {error}
          </div>
        )}
        <form onSubmit={handleSearch} className="row no-print">
          <div className="field">
            <label htmlFor="filter-category">Type</label>
            <select
              id="filter-category"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
            >
              <option value="">All types</option>
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor="filter-district">District</label>
            <select
              id="filter-district"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
            >
              <option value="">All districts</option>
              {districts.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ minWidth: 100 }}>
            <label htmlFor="filter-price">Price</label>
            <select
              id="filter-price"
              value={priceLevel}
              onChange={(e) => setPriceLevel(e.target.value)}
            >
              <option value="">Any</option>
              <option value="1">1 ($)</option>
              <option value="2">2 ($$)</option>
              <option value="3">3 ($$$)</option>
              <option value="4">4 ($$$$)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="filter-weekday">Open weekday</label>
            <select
              id="filter-weekday"
              value={weekday}
              onChange={(e) => setWeekday(e.target.value)}
            >
              {WEEKDAYS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ minWidth: 110 }}>
            <label htmlFor="filter-time">At (ICT)</label>
            <input
              id="filter-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Filtering...' : 'Filter'}
          </button>
          <button type="button" className="btn-secondary" onClick={handleReset} disabled={loading}>
            Reset
          </button>
        </form>
      </section>

      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>Place &amp; Address</th>
            <th>Type / Setting</th>
            <th>Hours</th>
            <th className="num">Ticket / Tier</th>
          </tr>
        </thead>
        <tbody>
          {results.map((place) => (
            <tr key={place.id}>
              <td className="mono muted">{place.id}</td>
              <td>
                <a
                  href={`/places/${place.id}`}
                  style={{ fontWeight: 600 }}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/places/${place.id}`);
                  }}
                >
                  {place.name}
                </a>
                <div className="muted">
                  {place.address} · {place.district}
                </div>
              </td>
              <td className="mono muted">
                {place.category} · {place.indoor_outdoor}
              </td>
              <td className="mono muted">{summarizeHours(place.opening_hours)}</td>
              <td className="num">
                {place.ticket_price_vnd === null
                  ? 'Unknown'
                  : place.ticket_price_vnd === 0
                    ? 'Free'
                    : formatVnd(place.ticket_price_vnd)}{' '}
                <span className="muted">{'$'.repeat(Math.max(1, place.price_level))}</span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
