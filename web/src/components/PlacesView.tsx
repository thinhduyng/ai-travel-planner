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

  // Initial load for filter options + default list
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

  // Load detail when route is /places/:id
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
      setError('Select both a weekday and a time (HH:MM) to filter by opening hours.');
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
        <p>
          <button type="button" className="btn-secondary" onClick={() => onNavigate('/places')}>
            ← Back to Places
          </button>
        </p>
        {error && (
          <div className="alert-red" role="alert">
            {error}
          </div>
        )}
        {detailLoading && <p className="muted">Loading place details...</p>}
        {detail && (
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>{detail.place.name}</h2>
                {detail.place.name_en && <p className="muted" style={{ marginTop: 0 }}>{detail.place.name_en}</p>}
              </div>
              <span className="mono muted">{detail.place.id}</span>
            </div>
            <p>
              <span className="badge">{detail.place.category}</span>
              <span className="badge">{detail.place.district}</span>
              <span className={`badge badge-${detail.place.indoor_outdoor === 'indoor' ? 'indoor' : 'outdoor'}`}>
                {detail.place.indoor_outdoor}
              </span>
              <span className="badge">{'$'.repeat(Math.max(1, detail.place.price_level))}</span>
            </p>
            <p>{detail.place.description}</p>
            <p className="muted">
              <strong>Address:</strong> {detail.place.address} ·{' '}
              <strong>Typical visit:</strong> {detail.place.typical_duration_min} min ·{' '}
              <strong>Entry ticket:</strong>{' '}
              {detail.place.ticket_price_vnd === null
                ? 'Unknown'
                : detail.place.ticket_price_vnd === 0
                  ? 'Free'
                  : formatVnd(detail.place.ticket_price_vnd)}
            </p>

            <h3>Opening Hours (Vietnam local time)</h3>
            <table>
              <thead>
                <tr>
                  <th>Weekday</th>
                  <th>Open periods</th>
                </tr>
              </thead>
              <tbody>
                {['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map((d) => {
                  const periods = detail.place.opening_hours?.[d] ?? [];
                  return (
                    <tr key={d}>
                      <td style={{ textTransform: 'uppercase', width: 90 }}>{d}</td>
                      <td>
                        {periods.length === 0
                          ? 'Closed'
                          : periods.map(([o, c]) => `${o}–${c}`).join(', ')}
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

            <h3 style={{ marginTop: 20 }}>Menu &amp; Prices</h3>
            <p className="muted">
              Menu prices are the authoritative cost (including entry tickets where listed as kind{' '}
              <code>ticket</code>).
            </p>
            {detail.menu.length === 0 ? (
              <p className="muted">No menu items listed.</p>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Kind</th>
                    <th>Price</th>
                    <th>ID</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.menu.map((item) => (
                    <tr key={item.item_id}>
                      <td>{item.name}</td>
                      <td>
                        <span className="badge">{item.kind}</span>
                      </td>
                      <td>{item.price_vnd === null ? 'Unknown' : formatVnd(item.price_vnd)}</td>
                      <td className="mono muted">{item.item_id}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div>
      <div className="card">
        <h2>Search Checked Places ({results.length})</h2>
        {error && (
          <div className="alert-red" role="alert">
            {error}
          </div>
        )}
        <form onSubmit={handleSearch} className="row">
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
          <div className="field">
            <label htmlFor="filter-price">Price level</label>
            <select
              id="filter-price"
              value={priceLevel}
              onChange={(e) => setPriceLevel(e.target.value)}
            >
              <option value="">Any price</option>
              <option value="1">1 ($)</option>
              <option value="2">2 ($$)</option>
              <option value="3">3 ($$$)</option>
              <option value="4">4 ($$$$)</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="filter-weekday">Open on weekday</label>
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
          <div className="field">
            <label htmlFor="filter-time">At time (ICT HH:MM)</label>
            <input
              id="filter-time"
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
            />
          </div>
          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'Searching...' : 'Search'}
          </button>
          <button type="button" className="btn-secondary" onClick={handleReset} disabled={loading}>
            Reset
          </button>
        </form>
      </div>

      <div className="grid">
        {results.map((place) => (
          <div key={place.id} className="card" style={{ marginBottom: 0 }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
              <h3 style={{ marginBottom: 4, fontSize: '1rem' }}>
                <a
                  href={`/places/${place.id}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/places/${place.id}`);
                  }}
                >
                  {place.name}
                </a>
              </h3>
              <span className="mono muted">{place.id}</span>
            </div>
            <p style={{ margin: '6px 0' }}>
              <span className="badge">{place.category}</span>
              <span className="badge">{place.district}</span>
              <span className={`badge badge-${place.indoor_outdoor === 'indoor' ? 'indoor' : 'outdoor'}`}>
                {place.indoor_outdoor}
              </span>
              <span className="badge">{'$'.repeat(Math.max(1, place.price_level))}</span>
            </p>
            <p className="muted" style={{ marginBottom: 10 }}>
              {place.description.length > 120
                ? `${place.description.slice(0, 117)}...`
                : place.description}
            </p>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => onNavigate(`/places/${place.id}`)}
            >
              View menu &amp; hours
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
