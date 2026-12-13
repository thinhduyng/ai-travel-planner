import { useEffect, useMemo, useState } from 'react';
import { ApiError, getPlaceDetail } from '../api';
import {
  IconBuilding,
  IconChevronLeft,
  IconClock,
  IconExternalLink,
  IconTicket,
} from '../components/Icons';
import { AppShell, ErrorNotice, isPlaceOpenNow } from '../components/Layout';
import { OsmMap } from '../components/OsmMap';
import {
  categoryLabel,
  getVietnamWeekday,
  interestLabel,
  useI18n,
  WEEKDAYS,
  weekdayFull,
  type WeekdayKey,
} from '../i18n';
import { useRouter } from '../router';
import { formatCurrency } from '../storage';
import type { PlaceDetailResponse } from '../types';

function formatHoursRow(periods: [string, string][] | undefined, closedText: string): string {
  if (!periods || periods.length === 0) return closedText;
  return periods.map(([open, close]) => `${open}–${close}`).join(', ');
}

export function PlaceDetailScreen({ placeId }: { placeId: string }) {
  const { t, locale } = useI18n();
  const { location, back } = useRouter();
  const [data, setData] = useState<PlaceDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const selectedWeekday = useMemo(() => {
    const params = new URLSearchParams(location.search);
    const w = params.get('weekday');
    if (w && (WEEKDAYS as readonly string[]).includes(w)) {
      return { day: w as WeekdayKey, isFilterSelected: true };
    }
    return { day: getVietnamWeekday(), isFilterSelected: false };
  }, [location.search]);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getPlaceDetail(placeId);
      setData(res);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setError(t.errNotFound);
      } else {
        setError(t.errServiceUnavailable);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placeId]);

  const place = data?.place;
  const menu = data?.menu ?? [];

  const title = place
    ? locale === 'en' && place.name_en
      ? place.name_en
      : place.name
    : '';

  const spaceText =
    place?.indoor_outdoor === 'indoor'
      ? t.indoorSpace
      : place?.indoor_outdoor === 'outdoor'
        ? t.outdoorSpace
        : t.mixedSpace;

  const openStatus = useMemo(() => (place ? isPlaceOpenNow(place) : null), [place]);

  const kindLabel = (kind: string): string => {
    switch (kind) {
      case 'ticket':
        return t.menuKindTicket;
      case 'food':
        return t.menuKindFood;
      case 'drink':
        return t.menuKindDrink;
      default:
        return t.menuKindService;
    }
  };

  const renderOpeningHours = () => {
    if (!place) return null;
    return (
      <div>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <h2 className="h2">{t.openingHoursTitle}</h2>
          {openStatus !== null && (
            <span className={`status-pill ${openStatus ? 'status-pill--open' : 'status-pill--closed'}`}>
              {openStatus ? t.openNow : t.closedNow}
            </span>
          )}
        </div>
        <div>
          {WEEKDAYS.map((day) => {
            const isHighlighted = day === selectedWeekday.day;
            const periods = place.opening_hours?.[day];
            const tag = isHighlighted
              ? selectedWeekday.isFilterSelected
                ? ` ${t.selectedDayTag}`
                : ` ${t.todayTag}`
              : '';
            return (
              <div
                key={day}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '6px 0',
                  borderBottom: '1px solid var(--line)',
                  fontSize: 14,
                  fontWeight: isHighlighted ? 600 : 400,
                  color: isHighlighted ? 'var(--green)' : 'var(--text)',
                }}
              >
                <span>
                  {weekdayFull(day, locale)}
                  {tag}
                </span>
                <span className="tabular" style={{ textAlign: 'right' }}>
                  {formatHoursRow(periods, t.closedLabel)}
                </span>
              </div>
            );
          })}
        </div>
        {place.opening_hours_note && (
          <p style={{ margin: '10px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            {place.opening_hours_note}
          </p>
        )}
      </div>
    );
  };

  const renderMenu = () => (
    <section>
      <h2 className="h2" style={{ marginBottom: 6 }}>
        {t.servicesMenuTitle}
      </h2>
      {menu.map((item, idx) => (
        <div
          key={item.item_id}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 16,
            padding: '12px 0',
            borderBottom: idx === menu.length - 1 ? 'none' : '1px solid var(--line)',
            fontSize: 15,
            lineHeight: 1.45,
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div>{item.name}</div>
            <span className="kind-tag" style={{ marginTop: 4 }}>
              {kindLabel(item.kind)}
            </span>
          </div>
          <span className="tabular" style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>
            {item.price_vnd === null
              ? t.noPriceYet
              : item.price_vnd === 0
                ? t.freeLabel
                : formatCurrency(item.price_vnd, locale)}
          </span>
        </div>
      ))}
    </section>
  );

  const renderSources = () => {
    if (!place) return null;
    return (
      <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: 'var(--text-muted)' }}>
        {t.dataSourceLabel}{' '}
        {place.sources && place.sources.length > 0 && (
          <>
            <a href={place.sources[0].url} target="_blank" rel="noreferrer">
              {t.officialSite}
            </a>
            {', '}
          </>
        )}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>
        {', '}
        <a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">
          Wikimedia Commons
        </a>
      </p>
    );
  };

  return (
    <AppShell activeTab="explore" showBottomTabs={false}>
      {loading ? (
        <div className="page-responsive" style={{ padding: 20 }}>
          <div className="skeleton" style={{ height: 240, borderRadius: 16 }} />
          <div className="skeleton" style={{ width: '40%', height: 14, marginTop: 20 }} />
          <div className="skeleton" style={{ width: '70%', height: 32, marginTop: 10 }} />
        </div>
      ) : error || !place ? (
        <div className="page-narrow" style={{ padding: 20 }}>
          <button
            type="button"
            className="btn-text"
            onClick={() => back('/explore')}
            style={{ marginBottom: 12 }}
          >
            <IconChevronLeft size={18} />
            {t.back}
          </button>
          <ErrorNotice message={error || t.errNotFound} onRetry={() => void load()} />
        </div>
      ) : (
        <>
          {/* ==================== MOBILE LAYOUT (M2) ==================== */}
          <div className="mobile-only page-narrow" style={{ paddingBottom: 40 }}>
            <div style={{ position: 'relative' }}>
              <OsmMap
                places={[place]}
                singlePin
                height={240}
                style={{ borderRadius: 0, borderLeft: 0, borderRight: 0 }}
                ariaLabel={`${t.mapBtn} ${place.name}`}
              />
              <button
                type="button"
                aria-label={t.back}
                onClick={() => back('/explore')}
                className="icon-btn icon-btn-circle"
                style={{ position: 'absolute', left: 16, top: 14, zIndex: 6 }}
              >
                <IconChevronLeft size={20} />
              </button>
            </div>

            <section style={{ padding: '20px 20px 0' }}>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
                {categoryLabel(place.category, place.category_vi, locale)} · {place.district}
              </p>
              <h1 className="h1" style={{ marginTop: 4, fontSize: 30, lineHeight: 1.15 }}>
                {title}
              </h1>
              {locale === 'en' && place.name_en && place.name_en !== place.name && (
                <p style={{ margin: '2px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
                  {place.name}
                </p>
              )}
              <p style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
                {place.address}
              </p>
              {place.description && (
                <p style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.55 }}>
                  {place.description}
                </p>
              )}

              <div style={{ marginTop: 14, borderTop: '1px solid var(--line)' }}>
                <div className="list-row" style={{ gap: 12, padding: '13px 0' }}>
                  <IconTicket size={20} style={{ color: 'var(--green)' }} />
                  <span>
                    {place.ticket_price_vnd !== null && place.ticket_price_vnd > 0
                      ? t.ticketAdmission(formatCurrency(place.ticket_price_vnd, locale))
                      : t.freeAdmission}
                  </span>
                </div>
                <div className="list-row" style={{ gap: 12, padding: '13px 0' }}>
                  <IconBuilding size={20} style={{ color: 'var(--green)' }} />
                  <span>{spaceText}</span>
                </div>
                {place.typical_duration_min > 0 && (
                  <div className="list-row" style={{ gap: 12, padding: '13px 0' }}>
                    <IconClock size={20} style={{ color: 'var(--green)' }} />
                    <span>{t.typicalDuration(place.typical_duration_min)}</span>
                  </div>
                )}
              </div>
            </section>

            <section style={{ padding: '22px 20px 0' }}>{renderOpeningHours()}</section>
            <div style={{ padding: '22px 20px 0' }}>{renderMenu()}</div>
            <div style={{ padding: '18px 20px 0' }}>{renderSources()}</div>
          </div>

          {/* ==================== DESKTOP 2-COLUMN LAYOUT ==================== */}
          <main className="desktop-only page-responsive">
            <button
              type="button"
              className="btn-text"
              style={{ marginBottom: 14, fontSize: 14, minHeight: 36 }}
              onClick={() => back('/explore')}
            >
              <IconChevronLeft size={16} />
              {t.back}
            </button>

            <div className="split-2col">
              {/* Left main content column */}
              <div>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
                  {categoryLabel(place.category, place.category_vi, locale)} · {place.district}
                </p>
                <h1 className="h1" style={{ marginTop: 6 }}>
                  {title}
                </h1>
                {locale === 'en' && place.name_en && place.name_en !== place.name && (
                  <p style={{ margin: '4px 0 0', fontSize: 15, color: 'var(--text-muted)' }}>
                    {place.name}
                  </p>
                )}
                <p style={{ margin: '8px 0 0', fontSize: 15, color: 'var(--text-muted)' }}>
                  {place.address}
                </p>

                {place.description && (
                  <p style={{ margin: '16px 0 0', fontSize: 16, lineHeight: 1.65 }}>
                    {place.description}
                  </p>
                )}

                {place.interests && place.interests.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
                    {place.interests.map((tag) => (
                      <span
                        key={tag}
                        className="kind-tag"
                        style={{ padding: '4px 10px', fontSize: 12 }}
                      >
                        {interestLabel(tag, locale)}
                      </span>
                    ))}
                  </div>
                )}

                {/* Key facts bar */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
                    gap: 12,
                    marginTop: 22,
                    padding: '16px 0',
                    borderTop: '1px solid var(--line)',
                    borderBottom: '1px solid var(--line)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                    <IconTicket size={18} style={{ color: 'var(--green)' }} />
                    <span>
                      {place.ticket_price_vnd !== null && place.ticket_price_vnd > 0
                        ? t.ticketAdmission(formatCurrency(place.ticket_price_vnd, locale))
                        : t.freeAdmission}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                    <IconBuilding size={18} style={{ color: 'var(--green)' }} />
                    <span>{spaceText}</span>
                  </div>
                  {place.typical_duration_min > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14 }}>
                      <IconClock size={18} style={{ color: 'var(--green)' }} />
                      <span>{t.typicalDuration(place.typical_duration_min)}</span>
                    </div>
                  )}
                </div>

                {/* Menu / Services */}
                <div style={{ marginTop: 28 }}>{renderMenu()}</div>

                {/* Sources */}
                <div style={{ marginTop: 24, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
                  {renderSources()}
                </div>
              </div>

              {/* Right sticky sidebar: interactive OpenFreeMap + Opening Hours */}
              <aside className="sticky-col" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div>
                  <OsmMap
                    places={[place]}
                    singlePin
                    height={320}
                    style={{ borderRadius: 16 }}
                    ariaLabel={`${t.mapBtn} ${place.name}`}
                  />
                  <div style={{ marginTop: 8, textAlign: 'right' }}>
                    <a
                      href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lon}#map=16/${place.lat}/${place.lon}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: 13,
                        fontWeight: 600,
                        textDecoration: 'none',
                      }}
                    >
                      <span>{t.openInOsm}</span>
                      <IconExternalLink size={14} />
                    </a>
                  </div>
                </div>

                <div className="surface-card">{renderOpeningHours()}</div>
              </aside>
            </div>
          </main>
        </>
      )}
    </AppShell>
  );
}
