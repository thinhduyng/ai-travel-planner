import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { searchPlaces, type PlaceFilters } from '../api';
import {
  IconChevronLeft,
  IconFilter,
  IconList,
  IconMap,
  IconSearch,
} from '../components/Icons';
import {
  AppShell,
  BrandLogo,
  ErrorNotice,
  PlaceRow,
  SkeletonList,
} from '../components/Layout';
import { OsmMap } from '../components/OsmMap';
import { useApp } from '../context';
import {
  CATEGORIES,
  DISTRICTS,
  categoryLabel,
  useI18n,
  WEEKDAYS,
  weekdayShort,
  type WeekdayKey,
} from '../i18n';
import { Link, useRouter } from '../router';
import type { Place } from '../types';
import { FilterSheet } from './FilterSheet';

const PAGE_SIZE = 12;

function parseFiltersFromSearch(search: string): PlaceFilters {
  const params = new URLSearchParams(search);
  const category = params.get('category') || undefined;
  const district = params.get('district') || undefined;
  const price_level = params.get('price_level') || undefined;
  const weekday = params.get('weekday') || undefined;
  const time = params.get('time') || undefined;
  if (weekday && time) {
    return { category, district, price_level, weekday, time };
  }
  return { category, district, price_level };
}

function buildExploreUrl(filters: PlaceFilters, base = '/explore'): string {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.district) params.set('district', filters.district);
  if (filters.price_level) params.set('price_level', filters.price_level);
  if (filters.weekday && filters.time) {
    params.set('weekday', filters.weekday);
    params.set('time', filters.time);
  }
  const qs = params.toString();
  return qs ? `${base}?${qs}` : base;
}

function countActiveFilters(f: PlaceFilters): number {
  let n = 0;
  if (f.category) n += 1;
  if (f.district) n += 1;
  if (f.price_level) n += 1;
  if (f.weekday && f.time) n += 1;
  return n;
}

export function ExploreScreen({ mode }: { mode: 'home' | 'explore' }) {
  const { me, catalogPlaces, catalogLoading, catalogError, refreshCatalog } = useApp();
  const { t, locale } = useI18n();
  const { location, navigate } = useRouter();

  const filters = useMemo(() => parseFiltersFromSearch(location.search), [location.search]);
  const activeFilterCount = countActiveFilters(filters);

  const [places, setPlaces] = useState<Place[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [selectedMapPlaceId, setSelectedMapPlaceId] = useState<string | null>(null);
  const [hoursMenuOpen, setHoursMenuOpen] = useState(false);
  const hoursPopoverRef = useRef<HTMLDivElement | null>(null);

  // Close desktop opening-hours popover on outside click or Escape
  useEffect(() => {
    if (!hoursMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (hoursPopoverRef.current && !hoursPopoverRef.current.contains(e.target as Node)) {
        setHoursMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHoursMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [hoursMenuOpen]);

  const fetchFiltered = useCallback(async () => {
    if (activeFilterCount === 0 && catalogPlaces.length > 0) {
      setPlaces(catalogPlaces);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await searchPlaces(filters);
      const sorted = [...(res.places ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
      setPlaces(sorted);
    } catch {
      setError(t.errServiceUnavailable);
    } finally {
      setLoading(false);
    }
  }, [activeFilterCount, catalogPlaces, filters, t.errServiceUnavailable]);

  useEffect(() => {
    void fetchFiltered();
    setVisibleCount(PAGE_SIZE);
  }, [fetchFiltered]);

  const serverPlaces = activeFilterCount === 0 && places.length === 0 ? catalogPlaces : places;
  const effectivePlaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return serverPlaces;
    return serverPlaces.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.name_en && p.name_en.toLowerCase().includes(q)) ||
        p.district.toLowerCase().includes(q) ||
        p.address.toLowerCase().includes(q),
    );
  }, [serverPlaces, searchQuery]);

  const isLoading = loading || (activeFilterCount === 0 && catalogLoading && serverPlaces.length === 0);
  const displayError = error || (activeFilterCount === 0 ? catalogError : null);

  const updateFilters = (next: PlaceFilters) => {
    const base = mode === 'home' ? '/' : '/explore';
    navigate(buildExploreUrl(next, base), { replace: true });
  };

  const clearAllFilters = () => {
    setHoursMenuOpen(false);
    setSearchQuery('');
    updateFilters({});
  };

  const previewPlaces = useMemo(() => {
    if (catalogPlaces.length <= 4) return catalogPlaces;
    const preferredKeywords = ['Huỳnh Hoa', 'Dinh Độc Lập', 'Cà phê Vợt', 'Chợ Bến Thành'];
    const picked: Place[] = [];
    for (const kw of preferredKeywords) {
      const found = catalogPlaces.find((p) => p.name.includes(kw) && !picked.includes(p));
      if (found) picked.push(found);
    }
    for (const p of catalogPlaces) {
      if (picked.length >= 4) break;
      if (!picked.includes(p)) picked.push(p);
    }
    return picked;
  }, [catalogPlaces]);

  const visiblePlaces = effectivePlaces.slice(0, visibleCount);
  const totalCatalogCount = catalogPlaces.length || serverPlaces.length || 150;
  const hasAnyFilterOrSearch = activeFilterCount > 0 || searchQuery.trim().length > 0;

  const filterSummaryParts = useMemo(() => {
    const parts: string[] = [];
    if (filters.category) parts.push(categoryLabel(filters.category, undefined, locale));
    if (filters.district) parts.push(filters.district);
    if (filters.price_level) {
      parts.push(`${t.pricePrefix} ${'₫'.repeat(Number(filters.price_level))}`);
    }
    if (filters.weekday && filters.time) {
      parts.push(`${weekdayShort(filters.weekday as WeekdayKey, locale)} ${filters.time}`);
    }
    return parts;
  }, [filters, locale, t.pricePrefix]);

  const placeLink = (p: Place) => {
    const qs = filters.weekday ? `?weekday=${encodeURIComponent(filters.weekday)}` : '';
    return `/places/${encodeURIComponent(p.id)}${qs}`;
  };

  const startPlanTarget = me ? '/groups' : '/signin?next=/groups';

  return (
    <AppShell activeTab="explore">
      {/* ==================== MOBILE VIEW ==================== */}
      <div className="mobile-only page-narrow">
        {mode === 'home' ? (
          <>
            <header className="mobile-header">
              <BrandLogo compact />
              {me ? (
                <Link
                  to="/account"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 8,
                    textDecoration: 'none',
                    color: 'var(--text)',
                    fontSize: 14,
                    fontWeight: 600,
                  }}
                >
                  <span className="avatar-circle" style={{ width: 32, height: 32 }}>
                    {me.id.slice(0, 1).toUpperCase()}
                  </span>
                  <span>{me.id}</span>
                </Link>
              ) : (
                <Link
                  to="/signin"
                  style={{ fontSize: 15, fontWeight: 600, textDecoration: 'none', padding: '10px 0' }}
                >
                  {t.signIn}
                </Link>
              )}
            </header>

            {!me && (
              <section className="tile-band" style={{ padding: '20px 16px' }}>
                <div
                  style={{
                    background: 'var(--bg-page)',
                    borderRadius: 18,
                    padding: '22px 18px',
                    border: '1px solid var(--line-card)',
                  }}
                >
                  <h1 className="h1" style={{ fontSize: 30, lineHeight: 1.15 }}>
                    {t.heroTitle}
                  </h1>
                  <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
                    {t.heroSubtitleMobile}
                  </p>
                  <Link to={startPlanTarget} className="btn-primary" style={{ marginTop: 20 }}>
                    {t.startPlanning}
                  </Link>
                </div>
              </section>
            )}

            <section style={{ padding: '22px 20px 0' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>{t.navExplore}</h2>
                <Link
                  to="/explore"
                  style={{ fontSize: 15, fontWeight: 600, textDecoration: 'none', padding: '10px 0' }}
                >
                  {t.seeAll}
                </Link>
              </div>

              {catalogLoading && previewPlaces.length === 0 ? (
                <SkeletonList count={4} />
              ) : catalogError && previewPlaces.length === 0 ? (
                <div style={{ marginTop: 12 }}>
                  <ErrorNotice message={t.errServiceUnavailable} onRetry={() => void refreshCatalog()} />
                </div>
              ) : (
                <>
                  {previewPlaces.map((p) => (
                    <PlaceRow key={p.id} place={p} to={placeLink(p)} />
                  ))}
                  <Link
                    to="/explore"
                    className="btn-outline btn-outline-transparent"
                    style={{ marginTop: 16 }}
                  >
                    {t.seeAllPlacesCount(totalCatalogCount)}
                  </Link>
                </>
              )}
            </section>
          </>
        ) : (
          /* M1c · Full Explore List (Mobile) */
          <>
            <header style={{ display: 'flex', alignItems: 'center', gap: 4, padding: '10px 12px 0' }}>
              <Link to="/" className="icon-btn" aria-label={t.backHome}>
                <IconChevronLeft size={20} />
              </Link>
            </header>

            <section style={{ padding: '4px 20px 0' }}>
              <h1 className="h1">{t.navExplore}</h1>
              {activeFilterCount === 0 ? (
                <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
                  {t.placesSortedByName(effectivePlaces.length)}
                </p>
              ) : (
                <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
                  <b style={{ color: 'var(--text)' }}>{t.resultCount(effectivePlaces.length)}</b>
                  {' · '}
                  {t.filterCountChip(activeFilterCount)}
                  {' · '}
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    style={{
                      border: 0,
                      background: 'transparent',
                      color: 'var(--green)',
                      fontWeight: 600,
                      padding: 0,
                    }}
                  >
                    {t.clear}
                  </button>
                </p>
              )}

              <div className="search-pill-wrap" style={{ marginTop: 12, maxWidth: 'none' }}>
                <IconSearch size={16} style={{ position: 'absolute', left: 12, color: 'var(--text-muted)' }} />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchCatalogPlaceholder}
                  aria-label={t.searchCatalogPlaceholder}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`chip chip-bold ${activeFilterCount > 0 ? 'chip-filter-outline' : ''}`}
                  onClick={() => setFilterSheetOpen(true)}
                >
                  <IconFilter size={16} />
                  {activeFilterCount > 0
                    ? `${t.filterBtn} · ${activeFilterCount}`
                    : t.filterBtn}
                </button>
                <button
                  type="button"
                  className={`chip chip-bold ${mobileMapOpen ? 'chip-active' : ''}`}
                  aria-pressed={mobileMapOpen}
                  onClick={() => setMobileMapOpen((v) => !v)}
                >
                  {mobileMapOpen ? <IconList size={16} /> : <IconMap size={16} />}
                  {mobileMapOpen ? t.listBtn : t.mapBtn}
                </button>
              </div>
            </section>

            {mobileMapOpen ? (
              <section style={{ padding: '16px 20px 0' }}>
                <OsmMap
                  places={effectivePlaces.slice(0, 50)}
                  selectedId={selectedMapPlaceId}
                  onSelectPlace={(p) => setSelectedMapPlaceId(p.id)}
                  height={480}
                  style={{ borderRadius: 16 }}
                  ariaLabel={`${t.mapBtn} ${effectivePlaces.length}`}
                />
              </section>
            ) : (
              <section aria-label={t.navExplore} style={{ padding: '8px 20px 0' }}>
                {isLoading ? (
                  <SkeletonList count={8} />
                ) : displayError ? (
                  <div style={{ marginTop: 12 }}>
                    <ErrorNotice message={displayError} onRetry={() => void fetchFiltered()} />
                  </div>
                ) : effectivePlaces.length === 0 ? (
                  <div style={{ padding: '32px 0', textAlign: 'center' }}>
                    <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t.noPlacesFound}</p>
                    <p style={{ margin: '6px 0 18px', fontSize: 14, color: 'var(--text-muted)' }}>
                      {t.tryClearingFilters}
                    </p>
                    <button
                      type="button"
                      className="btn-outline"
                      style={{ width: 'auto', padding: '0 20px' }}
                      onClick={clearAllFilters}
                    >
                      {t.clearFilters}
                    </button>
                  </div>
                ) : (
                  <>
                    {visiblePlaces.map((p) => (
                      <PlaceRow key={p.id} place={p} to={placeLink(p)} />
                    ))}
                    <div style={{ padding: '18px 0 0', textAlign: 'center' }}>
                      {visibleCount < effectivePlaces.length && (
                        <button
                          type="button"
                          className="btn-outline"
                          onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                        >
                          {t.showMore}
                        </button>
                      )}
                      <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                        {t.viewingOfPlaces(visiblePlaces.length, effectivePlaces.length)}
                      </p>
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </div>

      {/* ==================== DESKTOP VIEW (D1) ==================== */}
      <div className="desktop-only">
        {mode === 'home' && !me && (
          <div className="tile-band">
            <section aria-labelledby="home-desktop-title" className="hero-desktop-grid">
              <div
                style={{
                  flex: '3 1 480px',
                  background: 'var(--bg-page)',
                  border: '1px solid var(--line-card)',
                  borderRadius: 20,
                  padding: '36px 40px',
                }}
              >
                <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>{t.cityName}</p>
                <h1
                  id="home-desktop-title"
                  className="font-display"
                  style={{ margin: '10px 0 0', fontSize: 48, lineHeight: 1.1 }}
                >
                  {t.heroTitle}
                </h1>
                <p
                  style={{
                    margin: '16px 0 0',
                    maxWidth: 560,
                    fontSize: 17,
                    lineHeight: 1.6,
                    color: 'var(--text-muted)',
                  }}
                >
                  {t.heroSubtitleDesktop}
                </p>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 26 }}>
                  <Link
                    to={startPlanTarget}
                    className="btn-primary"
                    style={{ width: 'auto', padding: '0 24px' }}
                  >
                    {t.startPlanning}
                  </Link>
                  <a
                    href="#kham-pha-d"
                    className="btn-outline"
                    style={{ width: 'auto', minHeight: 50, padding: '0 24px' }}
                  >
                    {t.explorePlaces}
                  </a>
                </div>
              </div>

              <div style={{ flex: '2 1 340px', display: 'flex' }}>
                <div
                  style={{
                    flex: 1,
                    background: '#FFFFFF',
                    border: '1px solid var(--line-card)',
                    borderRadius: 20,
                    padding: 30,
                  }}
                >
                  <h2 className="font-display" style={{ margin: '0 0 16px', fontSize: 22 }}>
                    {t.threeStepsTitle}
                  </h2>
                  <ol
                    style={{
                      listStyle: 'none',
                      margin: 0,
                      padding: 0,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 14,
                      fontSize: 15,
                      lineHeight: 1.45,
                    }}
                  >
                    {[
                      [1, t.step1Short, t.step1Desc],
                      [2, t.step2Short, t.step2Desc],
                      [3, t.step3Short, t.step3Desc],
                    ].map(([num, title, desc]) => (
                      <li key={String(num)} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                        <span
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            background: 'var(--green)',
                            color: '#FFFFFF',
                            fontSize: 13,
                            fontWeight: 700,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flex: 'none',
                          }}
                        >
                          {num}
                        </span>
                        <span>
                          <b style={{ fontWeight: 600 }}>{title}</b>
                          <br />
                          <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>{desc}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </section>
          </div>
        )}

        <main id="kham-pha-d" className="page-wide" style={{ padding: '40px 32px 48px' }}>
          <h2 style={{ margin: 0, fontSize: 24, fontWeight: 700 }}>{t.navExplore}</h2>
          <p style={{ margin: '6px 0 0', fontSize: 15, color: 'var(--text-muted)' }}>
            {t.trustedPlacesSubtitle(totalCatalogCount)}
          </p>

          {/* Desktop search + filter bar */}
          <div
            role="group"
            aria-label={t.filterBtn}
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: 8,
              alignItems: 'center',
              marginTop: 16,
              position: 'relative',
            }}
          >
            <div className="search-pill-wrap">
              <IconSearch size={16} style={{ position: 'absolute', left: 12, color: 'var(--text-muted)' }} />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchCatalogPlaceholder}
                aria-label={t.searchCatalogPlaceholder}
              />
            </div>

            <select
              className={`pill-select ${filters.category ? 'pill-select-active' : ''}`}
              aria-label={t.filterCategory}
              value={filters.category || ''}
              onChange={(e) =>
                updateFilters({ ...filters, category: e.target.value || undefined })
              }
            >
              <option value="">{t.allCategories}</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {locale === 'vi' ? c.vi : c.en}
                </option>
              ))}
            </select>

            <select
              className={`pill-select ${filters.district ? 'pill-select-active' : ''}`}
              aria-label={t.filterDistrict}
              value={filters.district || ''}
              onChange={(e) =>
                updateFilters({ ...filters, district: e.target.value || undefined })
              }
            >
              <option value="">{t.allDistricts}</option>
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>

            <select
              className={`pill-select ${filters.price_level ? 'pill-select-active' : ''}`}
              aria-label={t.filterPrice}
              value={filters.price_level || ''}
              onChange={(e) =>
                updateFilters({ ...filters, price_level: e.target.value || undefined })
              }
            >
              <option value="">{t.allPrices}</option>
              {(['1', '2', '3', '4'] as const).map((lvl) => (
                <option key={lvl} value={lvl}>
                  {`${t.pricePrefix} ${'₫'.repeat(Number(lvl))}`}
                </option>
              ))}
            </select>

            <div ref={hoursPopoverRef} style={{ position: 'relative' }}>
              <button
                type="button"
                className={`pill-select ${filters.weekday && filters.time ? 'pill-select-active' : ''}`}
                aria-expanded={hoursMenuOpen}
                onClick={() => setHoursMenuOpen((v) => !v)}
              >
                {filters.weekday && filters.time
                  ? `${weekdayShort(filters.weekday as WeekdayKey, locale)} · ${filters.time}`
                  : t.filterOpeningHours}
              </button>
              {hoursMenuOpen && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    left: 0,
                    zIndex: 25,
                    width: 320,
                    background: '#FFFFFF',
                    border: '1px solid var(--line-card)',
                    borderRadius: 16,
                    padding: 16,
                    boxShadow: '0 8px 24px rgba(28,36,32,.14)',
                  }}
                >
                  <p style={{ margin: '0 0 10px', fontSize: 14, fontWeight: 600 }}>
                    {t.filterOpeningHours}
                  </p>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
                      gap: 4,
                    }}
                  >
                    {WEEKDAYS.map((day) => (
                      <button
                        key={day}
                        type="button"
                        className="seg-btn"
                        aria-pressed={filters.weekday === day}
                        onClick={() => {
                          if (filters.weekday === day) {
                            updateFilters({ ...filters, weekday: undefined, time: undefined });
                          } else {
                            updateFilters({
                              ...filters,
                              weekday: day,
                              time: filters.time || '19:30',
                            });
                          }
                        }}
                      >
                        {weekdayShort(day, locale)}
                      </button>
                    ))}
                  </div>
                  <input
                    type="time"
                    value={filters.time || ''}
                    aria-label={t.timeSlotLabel}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (!val) {
                        updateFilters({ ...filters, weekday: undefined, time: undefined });
                      } else {
                        updateFilters({
                          ...filters,
                          weekday: filters.weekday || 'sat',
                          time: val,
                        });
                      }
                    }}
                    style={{
                      marginTop: 10,
                      width: '100%',
                      minHeight: 44,
                      border: '1px solid var(--control-border)',
                      borderRadius: 10,
                      padding: '0 10px',
                    }}
                  />
                  <div
                    style={{
                      marginTop: 10,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}
                  >
                    <button
                      type="button"
                      className="btn-text"
                      style={{ fontSize: 13, minHeight: 36 }}
                      onClick={() => {
                        updateFilters({ ...filters, weekday: undefined, time: undefined });
                        setHoursMenuOpen(false);
                      }}
                    >
                      {t.clear}
                    </button>
                    <button
                      type="button"
                      className="btn-primary btn-primary-sm"
                      style={{ minHeight: 36 }}
                      onClick={() => setHoursMenuOpen(false)}
                    >
                      {t.done}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {hasAnyFilterOrSearch && (
              <button
                type="button"
                onClick={clearAllFilters}
                style={{
                  border: 0,
                  background: 'transparent',
                  color: 'var(--green)',
                  fontSize: 14,
                  fontWeight: 600,
                  marginLeft: 6,
                  minHeight: 42,
                }}
              >
                {t.clearFilters}
              </button>
            )}
          </div>

          {/* 2-column split: numbered list + interactive OpenFreeMap */}
          <div className="explore-split">
            <section aria-label={t.navExplore} style={{ flex: '1 1 420px', minWidth: 0 }}>
              <p style={{ margin: '0 0 4px', fontSize: 14, color: 'var(--text-muted)' }}>
                <b style={{ color: 'var(--text)' }}>{t.resultCount(effectivePlaces.length)}</b>
                {filterSummaryParts.length > 0 && ` · ${filterSummaryParts.join(' · ')}`}
              </p>

              {isLoading ? (
                <SkeletonList count={8} />
              ) : displayError ? (
                <div style={{ marginTop: 12 }}>
                  <ErrorNotice message={displayError} onRetry={() => void fetchFiltered()} />
                </div>
              ) : effectivePlaces.length === 0 ? (
                <div style={{ padding: '40px 0' }}>
                  <p style={{ margin: 0, fontSize: 16, fontWeight: 600 }}>{t.noPlacesFound}</p>
                  <p style={{ margin: '6px 0 18px', fontSize: 14, color: 'var(--text-muted)' }}>
                    {t.tryClearingFilters}
                  </p>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ width: 'auto', padding: '0 20px' }}
                    onClick={clearAllFilters}
                  >
                    {t.clearFilters}
                  </button>
                </div>
              ) : (
                <>
                  {visiblePlaces.map((p, i) => (
                    <PlaceRow
                      key={p.id}
                      place={p}
                      to={placeLink(p)}
                      numberBadge={i + 1}
                      active={selectedMapPlaceId === p.id}
                      onHover={() => setSelectedMapPlaceId(p.id)}
                    />
                  ))}
                  {visibleCount < effectivePlaces.length && (
                    <div style={{ marginTop: 18, textAlign: 'center' }}>
                      <button
                        type="button"
                        className="btn-outline"
                        onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                      >
                        {t.showMore}
                      </button>
                      <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                        {t.viewingOfPlaces(visiblePlaces.length, effectivePlaces.length)}
                      </p>
                    </div>
                  )}
                </>
              )}
            </section>

            <div style={{ flex: '1 1 420px', minWidth: 0, position: 'sticky', top: 20 }}>
              <OsmMap
                places={visiblePlaces}
                selectedId={selectedMapPlaceId}
                onSelectPlace={(p) => setSelectedMapPlaceId(p.id)}
                height={580}
                style={{ borderRadius: 16 }}
                ariaLabel={`${t.mapBtn} · ${t.resultCount(visiblePlaces.length)}`}
              />
            </div>
          </div>
        </main>
      </div>

      <FilterSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        initialFilters={filters}
        onApply={(next) => navigate(buildExploreUrl(next, '/explore'), { replace: true })}
      />
    </AppShell>
  );
}
