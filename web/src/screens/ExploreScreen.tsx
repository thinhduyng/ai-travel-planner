import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { searchPlaces, type PlaceFilters } from '../api';
import {
  CategoryIcon,
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconFilter,
  IconGrid,
  IconList,
  IconMap,
  IconSearch,
} from '../components/Icons';
import {
  AppShell,
  ErrorNotice,
  SkeletonList,
} from '../components/Layout';
import { OpenAtWheelPicker, type OpenAtValue } from '../components/OpenAtWheelPicker';
import { OsmMap } from '../components/OsmMap';
import { Pagination } from '../components/Pagination';
import { useApp } from '../context';
import {
  CATEGORIES,
  DISTRICTS,
  PRICE_SEGMENTS,
  categoryLabel,
  formatPlaceClosingHint,
  formatPlacePrice,
  priceSegmentLabel,
  useI18n,
  weekdayShort,
  type WeekdayKey,
} from '../i18n';
import { Link, useRouter } from '../router';
import type { Place } from '../types';
import { FilterSheet } from './FilterSheet';

const DESKTOP_PAGE_SIZE = 6;
const MOBILE_PAGE_SIZE = 8;

type OpenMenu = 'category' | 'district' | 'price' | 'openAt' | null;

function parseExploreParams(search: string): { filters: PlaceFilters; page: number } {
  const params = new URLSearchParams(search);
  const category = params.get('category') || undefined;
  const district = params.get('district') || undefined;
  const price_level = params.get('price_level') || undefined;
  const weekday = params.get('weekday') || undefined;
  const time = params.get('time') || undefined;
  const rawPage = Number(params.get('page') || '1');
  const page = Number.isInteger(rawPage) && rawPage > 0 ? rawPage : 1;

  const filters: PlaceFilters =
    weekday && time
      ? { category, district, price_level, weekday, time }
      : { category, district, price_level };
  return { filters, page };
}

function buildExploreUrl(filters: PlaceFilters, page = 1): string {
  const params = new URLSearchParams();
  if (filters.category) params.set('category', filters.category);
  if (filters.district) params.set('district', filters.district);
  if (filters.price_level) params.set('price_level', filters.price_level);
  if (filters.weekday && filters.time) {
    params.set('weekday', filters.weekday);
    params.set('time', filters.time);
  }
  if (page > 1) params.set('page', String(page));
  const qs = params.toString();
  return qs ? `/explore?${qs}` : '/explore';
}

function countActiveFilters(f: PlaceFilters): number {
  let n = 0;
  if (f.category) n += 1;
  if (f.district) n += 1;
  if (f.price_level) n += 1;
  if (f.weekday && f.time) n += 1;
  return n;
}

export function ExploreScreen() {
  const { catalogPlaces, catalogLoading, catalogError } = useApp();
  const { t, locale } = useI18n();
  const { location, navigate } = useRouter();

  const { filters, page: urlPage } = useMemo(
    () => parseExploreParams(location.search),
    [location.search],
  );
  const activeFilterCount = countActiveFilters(filters);

  const [places, setPlaces] = useState<Place[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [mobileMapOpen, setMobileMapOpen] = useState(false);
  const [desktopShowMap, setDesktopShowMap] = useState(true);
  const [selectedMapPlaceId, setSelectedMapPlaceId] = useState<string | null>(null);

  // Desktop dropdown menus
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const [draftOpenAt, setDraftOpenAt] = useState<OpenAtValue>({ weekday: 'sat', time: '19:30' });
  const [openNowActive, setOpenNowActive] = useState(false);
  const filterBarRef = useRef<HTMLDivElement | null>(null);
  const resultsTopRef = useRef<HTMLDivElement | null>(null);

  // Close desktop dropdowns on outside click / Escape
  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openMenu]);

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
  }, [fetchFiltered]);

  const serverPlaces = activeFilterCount === 0 && places.length === 0 ? catalogPlaces : places;

  // Client-side name search narrows current results (does not go to API URL)
  const effectivePlaces = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return serverPlaces;
    return serverPlaces.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.name_en && p.name_en.toLowerCase().includes(q)),
    );
  }, [serverPlaces, searchQuery]);

  const isLoading = loading || (activeFilterCount === 0 && catalogLoading && serverPlaces.length === 0);
  const displayError = error || (activeFilterCount === 0 ? catalogError : null);
  const totalCatalogCount = catalogPlaces.length || serverPlaces.length || 150;

  const updateFilters = (next: PlaceFilters) => {
    setOpenMenu(null);
    // Any filter change resets to page 1
    navigate(buildExploreUrl(next, 1));
  };

  const handleSearchChange = (nextQuery: string) => {
    setSearchQuery(nextQuery);
    if (urlPage !== 1) {
      navigate(buildExploreUrl(filters, 1), { replace: true });
    }
  };

  const clearAllFilters = () => {
    setOpenMenu(null);
    setOpenNowActive(false);
    setSearchQuery('');
    navigate('/explore');
  };

  const goToPage = (nextPage: number) => {
    navigate(buildExploreUrl(filters, nextPage));
    if (resultsTopRef.current) {
      resultsTopRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Pagination slices
  const desktopTotalPages = Math.max(1, Math.ceil(effectivePlaces.length / DESKTOP_PAGE_SIZE));
  const desktopPage = Math.min(urlPage, desktopTotalPages);
  const desktopSlice = effectivePlaces.slice(
    (desktopPage - 1) * DESKTOP_PAGE_SIZE,
    desktopPage * DESKTOP_PAGE_SIZE,
  );

  const mobileTotalPages = Math.max(1, Math.ceil(effectivePlaces.length / MOBILE_PAGE_SIZE));
  const mobilePage = Math.min(urlPage, mobileTotalPages);
  const mobileSlice = effectivePlaces.slice(
    (mobilePage - 1) * MOBILE_PAGE_SIZE,
    mobilePage * MOBILE_PAGE_SIZE,
  );

  const filterSummaryParts = useMemo(() => {
    const parts: string[] = [];
    if (filters.category) parts.push(categoryLabel(filters.category, undefined, locale));
    if (filters.district) parts.push(filters.district);
    if (filters.price_level) parts.push(priceSegmentLabel(filters.price_level, locale));
    if (filters.weekday && filters.time) {
      parts.push(
        t.openAtSummary(weekdayShort(filters.weekday as WeekdayKey, locale), filters.time),
      );
    }
    return parts;
  }, [filters, locale, t]);

  const placeLink = (p: Place) => {
    const qs = filters.weekday ? `?weekday=${encodeURIComponent(filters.weekday)}` : '';
    return `/places/${encodeURIComponent(p.id)}${qs}`;
  };

  const formatCardHighlightLine = (p: Place): string => {
    const price = formatPlacePrice(p, locale);
    const closing = formatPlaceClosingHint(p, locale);
    return closing ? `${price} · ${closing}` : price;
  };

  const hasAnyFilterOrSearch = activeFilterCount > 0 || searchQuery.trim().length > 0;

  return (
    <AppShell activeTab="explore">
      {/* ==================== MOBILE EXPLORE (M1c v3) ==================== */}
      <div className="mobile-only page-narrow" style={{ paddingBottom: 24 }}>
        <section ref={resultsTopRef} style={{ padding: '22px 20px 0' }}>
          <h1 className="h1" style={{ fontSize: 30 }}>
            {t.exploreSaigonTitle}
          </h1>
          <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
            {t.trustedPlacesSubtitle(totalCatalogCount)}
          </p>

          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              marginTop: 16,
              minHeight: 48,
              padding: '0 16px',
              border: '1px solid var(--control-border)',
              borderRadius: 999,
              background: '#FFFFFF',
              color: 'var(--text-muted)',
            }}
          >
            <IconSearch size={18} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={t.searchCatalogPlaceholder}
              aria-label={t.searchCatalogPlaceholder}
              style={{
                flex: 1,
                minWidth: 0,
                border: 0,
                outline: 0,
                fontSize: 15,
                background: 'transparent',
                color: 'var(--text)',
              }}
            />
          </label>

          <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              className={`chip chip-bold ${activeFilterCount > 0 ? 'chip-filter-outline' : ''}`}
              onClick={() => setFilterSheetOpen(true)}
            >
              <IconFilter size={16} />
              {activeFilterCount > 0 ? `${t.filterBtn} · ${activeFilterCount}` : t.filterBtn}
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
            {hasAnyFilterOrSearch && (
              <button
                type="button"
                className="btn-text"
                style={{ fontSize: 14, minHeight: 40, padding: '0 6px' }}
                onClick={clearAllFilters}
              >
                {t.clear}
              </button>
            )}
          </div>

          <p style={{ margin: '16px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            <b style={{ color: 'var(--text)' }}>{t.resultCount(effectivePlaces.length)}</b>
            {filterSummaryParts.length > 0
              ? ` · ${filterSummaryParts.join(' · ')}`
              : ` · ${locale === 'vi' ? 'xếp theo tên' : 'sorted by name'}`}
          </p>
        </section>

        {mobileMapOpen ? (
          <section style={{ padding: '14px 20px 0' }}>
            <OsmMap
              places={mobileSlice}
              selectedId={selectedMapPlaceId}
              onSelectPlace={(p) => setSelectedMapPlaceId(p.id)}
              height={460}
              style={{ borderRadius: 16 }}
              ariaLabel={`${t.mapBtn} · ${t.resultCount(mobileSlice.length)}`}
            />
            <Pagination
              currentPage={mobilePage}
              totalPages={mobileTotalPages}
              totalItems={effectivePlaces.length}
              pageSize={MOBILE_PAGE_SIZE}
              onPageChange={goToPage}
            />
          </section>
        ) : (
          <section aria-label={t.navExplore} style={{ padding: '10px 20px 0' }}>
            {isLoading ? (
              <SkeletonList count={6} />
            ) : displayError ? (
              <ErrorNotice message={displayError} onRetry={() => void fetchFiltered()} />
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
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {mobileSlice.map((p) => {
                    const title = locale === 'en' && p.name_en ? p.name_en : p.name;
                    const cat = categoryLabel(p.category, p.category_vi, locale);
                    return (
                      <Link key={p.id} to={placeLink(p)} className="place-card-mobile">
                        <span
                          className="tile-soft-bg"
                          style={{
                            width: 76,
                            height: 76,
                            borderRadius: 12,
                            flex: 'none',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <span
                            style={{
                              width: 38,
                              height: 38,
                              borderRadius: '50%',
                              background: '#FFFFFF',
                              color: 'var(--green)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <CategoryIcon category={p.category} size={20} />
                          </span>
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: 'block', fontSize: 16, fontWeight: 600, lineHeight: 1.3 }}>
                            {title}
                          </span>
                          <span
                            style={{
                              display: 'block',
                              marginTop: 3,
                              fontSize: 13,
                              color: 'var(--text-muted)',
                            }}
                          >
                            {cat} · {p.district}
                          </span>
                          <span
                            style={{
                              display: 'block',
                              marginTop: 3,
                              fontSize: 13,
                              fontWeight: 600,
                              color: 'var(--green)',
                            }}
                          >
                            {formatCardHighlightLine(p)}
                          </span>
                        </span>
                      </Link>
                    );
                  })}
                </div>

                <Pagination
                  currentPage={mobilePage}
                  totalPages={mobileTotalPages}
                  totalItems={effectivePlaces.length}
                  pageSize={MOBILE_PAGE_SIZE}
                  onPageChange={goToPage}
                />
              </>
            )}
          </section>
        )}
      </div>

      {/* ==================== DESKTOP EXPLORE (D1c v3) ==================== */}
      <main className="desktop-only page-wide" style={{ padding: '24px 32px 48px' }}>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
          <Link to="/" style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
            {t.navHome}
          </Link>
          {' / '}
          <b style={{ color: 'var(--green)' }}>{t.navExplore}</b>
        </p>

        <h1 className="font-display" style={{ margin: '18px 0 0', fontSize: 52, lineHeight: 1.05 }}>
          {t.exploreSaigonTitle}
        </h1>
        <p style={{ margin: '10px 0 0', fontSize: 16, color: 'var(--text-muted)' }}>
          {t.trustedPlacesSubtitle(totalCatalogCount)}
        </p>

        {/* White rounded Filter Bar */}
        <div
          ref={filterBarRef}
          role="search"
          aria-label={t.filterBtn}
          style={{
            position: 'relative',
            marginTop: 24,
            background: '#FFFFFF',
            border: '1px solid var(--line)',
            borderRadius: 20,
            padding: 14,
            display: 'flex',
            flexWrap: 'wrap',
            gap: 10,
            alignItems: 'center',
          }}
        >
          <label
            style={{
              flex: '1 1 240px',
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              minHeight: 46,
              padding: '0 16px',
              border: '1px solid var(--control-border)',
              borderRadius: 999,
              color: 'var(--text-muted)',
            }}
          >
            <IconSearch size={18} />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={t.searchCatalogPlaceholder}
              aria-label={t.searchCatalogPlaceholder}
              style={{
                flex: 1,
                minWidth: 0,
                border: 0,
                outline: 0,
                fontSize: 15,
                background: 'transparent',
                color: 'var(--text)',
              }}
            />
          </label>

          {/* Category dropdown */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className={`dd-btn ${filters.category ? 'dd-btn--on' : ''}`}
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'category'}
              onClick={() => setOpenMenu((m) => (m === 'category' ? null : 'category'))}
            >
              <span>
                {filters.category
                  ? `${t.categoryFieldLabel}: ${categoryLabel(filters.category, undefined, locale)}`
                  : t.filterCategory}
              </span>
              <IconChevronDown size={16} />
            </button>
            {openMenu === 'category' && (
              <div role="listbox" aria-label={t.filterCategory} className="dd-menu">
                <button
                  type="button"
                  role="option"
                  aria-selected={!filters.category}
                  className={`dd-option ${!filters.category ? 'dd-option--selected' : ''}`}
                  onClick={() => updateFilters({ ...filters, category: undefined })}
                >
                  <span>{t.allCategories}</span>
                  {!filters.category && <IconCheck size={15} />}
                </button>
                {CATEGORIES.map((c) => {
                  const selected = filters.category === c.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`dd-option ${selected ? 'dd-option--selected' : ''}`}
                      onClick={() => updateFilters({ ...filters, category: c.id })}
                    >
                      <span>{locale === 'vi' ? c.vi : c.en}</span>
                      {selected && <IconCheck size={15} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* District dropdown */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className={`dd-btn ${filters.district ? 'dd-btn--on' : ''}`}
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'district'}
              onClick={() => setOpenMenu((m) => (m === 'district' ? null : 'district'))}
            >
              <span>
                {filters.district ? `${t.filterDistrict}: ${filters.district}` : t.filterDistrict}
              </span>
              <IconChevronDown size={16} />
            </button>
            {openMenu === 'district' && (
              <div role="listbox" aria-label={t.filterDistrict} className="dd-menu">
                <button
                  type="button"
                  role="option"
                  aria-selected={!filters.district}
                  className={`dd-option ${!filters.district ? 'dd-option--selected' : ''}`}
                  onClick={() => updateFilters({ ...filters, district: undefined })}
                >
                  <span>{t.allDistricts}</span>
                  {!filters.district && <IconCheck size={15} />}
                </button>
                {DISTRICTS.map((d) => {
                  const selected = filters.district === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`dd-option ${selected ? 'dd-option--selected' : ''}`}
                      onClick={() => updateFilters({ ...filters, district: d })}
                    >
                      <span>{d}</span>
                      {selected && <IconCheck size={15} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Price Segment (Phân khúc) dropdown — words only */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className={`dd-btn ${filters.price_level ? 'dd-btn--on' : ''}`}
              aria-haspopup="listbox"
              aria-expanded={openMenu === 'price'}
              onClick={() => setOpenMenu((m) => (m === 'price' ? null : 'price'))}
            >
              <span>
                {filters.price_level
                  ? `${t.priceSegmentLabel}: ${priceSegmentLabel(filters.price_level, locale)}`
                  : t.priceSegmentLabel}
              </span>
              <IconChevronDown size={16} />
            </button>
            {openMenu === 'price' && (
              <div role="listbox" aria-label={t.priceSegmentLabel} className="dd-menu">
                <button
                  type="button"
                  role="option"
                  aria-selected={!filters.price_level}
                  className={`dd-option ${!filters.price_level ? 'dd-option--selected' : ''}`}
                  onClick={() => updateFilters({ ...filters, price_level: undefined })}
                >
                  <span>{t.allSegments}</span>
                  {!filters.price_level && <IconCheck size={15} />}
                </button>
                {PRICE_SEGMENTS.map((seg) => {
                  const selected = filters.price_level === seg.level;
                  return (
                    <button
                      key={seg.level}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      className={`dd-option ${selected ? 'dd-option--selected' : ''}`}
                      onClick={() => updateFilters({ ...filters, price_level: seg.level })}
                    >
                      <span>{locale === 'vi' ? seg.vi : seg.en}</span>
                      {selected && <IconCheck size={15} />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Open At (Mở cửa lúc) dropdown with iOS-style wheel picker */}
          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className={`dd-btn ${filters.weekday && filters.time ? 'dd-btn--on' : ''}`}
              aria-haspopup="dialog"
              aria-expanded={openMenu === 'openAt'}
              onClick={() => {
                if (openMenu !== 'openAt') {
                  setDraftOpenAt(
                    filters.weekday && filters.time
                      ? { weekday: filters.weekday as WeekdayKey, time: filters.time }
                      : { weekday: 'sat', time: '19:30' },
                  );
                }
                setOpenMenu((m) => (m === 'openAt' ? null : 'openAt'));
              }}
            >
              <span>
                {filters.weekday && filters.time
                  ? `${t.openAtLabel}: ${weekdayShort(filters.weekday as WeekdayKey, locale)} · ${filters.time}`
                  : t.openAtLabel}
              </span>
              <IconChevronDown size={16} />
            </button>

            {openMenu === 'openAt' && (
              <div
                role="dialog"
                aria-label={t.openAtLabel}
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  right: 0,
                  width: 340,
                  background: '#FFFFFF',
                  border: '1px solid var(--line)',
                  borderRadius: 18,
                  padding: '16px 18px 18px',
                  boxShadow: '0 12px 32px rgba(28,36,32,.16)',
                  zIndex: 30,
                }}
              >
                <OpenAtWheelPicker
                  value={draftOpenAt}
                  onChange={setDraftOpenAt}
                  openNowActive={openNowActive}
                  onToggleOpenNow={setOpenNowActive}
                />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ width: 'auto', minHeight: 42, padding: '0 16px', fontSize: 14 }}
                    onClick={() => {
                      setOpenNowActive(false);
                      updateFilters({ ...filters, weekday: undefined, time: undefined });
                    }}
                  >
                    {t.reset}
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-primary-sm"
                    style={{ minHeight: 42, padding: '0 18px' }}
                    onClick={() =>
                      updateFilters({
                        ...filters,
                        weekday: draftOpenAt.weekday,
                        time: draftOpenAt.time,
                      })
                    }
                  >
                    {t.apply}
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
                padding: '0 8px',
                minHeight: 44,
              }}
            >
              {t.clearFilters}
            </button>
          )}
        </div>

        {/* Result count + View Mode Toggle (Lưới / Lưới và bản đồ) */}
        <div
          ref={resultsTopRef}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 12,
            marginTop: 22,
          }}
        >
          <p style={{ margin: 0, fontSize: 15, color: 'var(--text-muted)' }}>
            <b style={{ color: 'var(--text)' }}>{t.resultCount(effectivePlaces.length)}</b>
            {filterSummaryParts.length > 0 && ` · ${filterSummaryParts.join(' · ')}`}
          </p>

          <div
            role="group"
            aria-label={t.viewModeAria}
            style={{
              display: 'flex',
              padding: 4,
              borderRadius: 12,
              background: 'var(--bg-subtle)',
            }}
          >
            <button
              type="button"
              aria-pressed={!desktopShowMap}
              onClick={() => setDesktopShowMap(false)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                minHeight: 38,
                padding: '0 14px',
                border: 0,
                borderRadius: 9,
                background: !desktopShowMap ? '#FFFFFF' : 'transparent',
                fontSize: 14,
                fontWeight: !desktopShowMap ? 600 : 400,
                color: !desktopShowMap ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              <IconGrid size={16} />
              {t.viewModeGrid}
            </button>
            <button
              type="button"
              aria-pressed={desktopShowMap}
              onClick={() => setDesktopShowMap(true)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                minHeight: 38,
                padding: '0 14px',
                border: 0,
                borderRadius: 9,
                background: desktopShowMap ? '#FFFFFF' : 'transparent',
                fontSize: 14,
                fontWeight: desktopShowMap ? 600 : 400,
                color: desktopShowMap ? 'var(--text)' : 'var(--text-muted)',
              }}
            >
              <IconMap size={16} />
              {t.viewModeGridAndMap}
            </button>
          </div>
        </div>

        {/* Card grid + optional OpenFreeMap side by side */}
        {isLoading ? (
          <div style={{ marginTop: 18 }}>
            <SkeletonList count={6} />
          </div>
        ) : displayError ? (
          <div style={{ marginTop: 18 }}>
            <ErrorNotice message={displayError} onRetry={() => void fetchFiltered()} />
          </div>
        ) : effectivePlaces.length === 0 ? (
          <div style={{ padding: '48px 0', textAlign: 'center' }}>
            <p style={{ margin: 0, fontSize: 17, fontWeight: 600 }}>{t.noPlacesFound}</p>
            <p style={{ margin: '6px 0 18px', fontSize: 14, color: 'var(--text-muted)' }}>
              {t.tryClearingFilters}
            </p>
            <button
              type="button"
              className="btn-outline"
              style={{ width: 'auto', padding: '0 22px' }}
              onClick={clearAllFilters}
            >
              {t.clearFilters}
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, marginTop: 16, alignItems: 'flex-start' }}>
              <div
                style={{
                  flex: '2 1 640px',
                  minWidth: 0,
                  display: 'grid',
                  gridTemplateColumns: desktopShowMap
                    ? 'repeat(auto-fill, minmax(230px, 1fr))'
                    : 'repeat(3, minmax(0, 1fr))',
                  gap: 16,
                }}
              >
                {desktopSlice.map((p, idx) => {
                  const title = locale === 'en' && p.name_en ? p.name_en : p.name;
                  const cat = categoryLabel(p.category, p.category_vi, locale);
                  const active = selectedMapPlaceId === p.id;
                  return (
                    <Link
                      key={p.id}
                      to={placeLink(p)}
                      className={`place-card-desktop ${active ? 'place-card-desktop--active' : ''}`}
                      onMouseEnter={() => setSelectedMapPlaceId(p.id)}
                      onMouseLeave={() => setSelectedMapPlaceId((cur) => (cur === p.id ? null : cur))}
                      onFocus={() => setSelectedMapPlaceId(p.id)}
                      onBlur={() => setSelectedMapPlaceId((cur) => (cur === p.id ? null : cur))}
                    >
                      <span
                        className="tile-soft-bg"
                        style={{
                          position: 'relative',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          height: 140,
                          overflow: 'hidden',
                        }}
                      >
                        {p.photos && p.photos.length > 0 ? (
                          <img
                            src={p.photos[0]}
                            alt={title}
                            loading="lazy"
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              display: 'block',
                            }}
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                          />
                        ) : (
                          <span
                            style={{
                              width: 52,
                              height: 52,
                              borderRadius: '50%',
                              background: '#FFFFFF',
                              color: 'var(--green)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            <CategoryIcon category={p.category} size={24} />
                          </span>
                        )}
                        {desktopShowMap && (
                          <span
                            className="tabular"
                            style={{
                              position: 'absolute',
                              left: 12,
                              top: 12,
                              width: 28,
                              height: 28,
                              borderRadius: '50%',
                              background: active ? 'var(--green)' : 'var(--text)',
                              color: '#FFFFFF',
                              fontSize: 12,
                              fontWeight: 700,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                            }}
                          >
                            {idx + 1}
                          </span>
                        )}
                      </span>

                      <span
                        style={{
                          padding: '16px 18px 18px',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 4,
                          flex: 1,
                        }}
                      >
                        <b style={{ fontSize: 17, fontWeight: 600, lineHeight: 1.3 }}>{title}</b>
                        <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                          {cat} · {p.district}
                        </span>
                        <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>
                          {formatCardHighlightLine(p)}
                        </span>
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 4,
                            marginTop: 'auto',
                            paddingTop: 8,
                            fontSize: 13,
                            fontWeight: 600,
                            color: 'var(--green)',
                          }}
                        >
                          {t.viewDetail}
                          <IconChevronRight size={14} />
                        </span>
                      </span>
                    </Link>
                  );
                })}
              </div>

              {desktopShowMap && (
                <div style={{ flex: '1 1 360px', minWidth: 0, position: 'sticky', top: 20 }}>
                  <OsmMap
                    places={desktopSlice}
                    selectedId={selectedMapPlaceId}
                    onSelectPlace={(p) => setSelectedMapPlaceId(p.id)}
                    height={540}
                    style={{ borderRadius: 20 }}
                    ariaLabel={`${t.mapBtn} · ${t.resultCount(desktopSlice.length)}`}
                  />
                </div>
              )}
            </div>

            <Pagination
              currentPage={desktopPage}
              totalPages={desktopTotalPages}
              totalItems={effectivePlaces.length}
              pageSize={DESKTOP_PAGE_SIZE}
              onPageChange={goToPage}
            />
          </>
        )}
      </main>

      <FilterSheet
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        initialFilters={filters}
        onApply={(next) => updateFilters(next)}
      />
    </AppShell>
  );
}
