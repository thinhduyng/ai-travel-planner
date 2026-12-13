import { useEffect, useMemo, useState } from 'react';
import { ApiError, getPlaceDetail } from '../api';
import { IconBuilding, IconChevronLeft, IconClock, IconTicket } from '../components/Icons';
import { AppShell, ErrorNotice } from '../components/Layout';
import { OsmMap } from '../components/OsmMap';
import {
  categoryLabel,
  getVietnamWeekday,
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

  return (
    <AppShell activeTab="explore" showBottomTabs={false}>
      <div className="page-narrow" style={{ paddingBottom: 40 }}>
        {loading ? (
          <div style={{ padding: 20 }}>
            <div className="skeleton" style={{ height: 200, borderRadius: 16 }} />
            <div className="skeleton" style={{ width: '40%', height: 14, marginTop: 20 }} />
            <div className="skeleton" style={{ width: '75%', height: 32, marginTop: 10 }} />
            <div className="skeleton" style={{ width: '60%', height: 14, marginTop: 10 }} />
          </div>
        ) : error || !place ? (
          <div style={{ padding: 20 }}>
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
            {/* Map banner */}
            <div style={{ position: 'relative' }}>
              <OsmMap
                places={[place]}
                singlePin
                height={220}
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

            {/* Header & key facts */}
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
                <p style={{ margin: '12px 0 0', fontSize: 15, lineHeight: 1.55, color: 'var(--text)' }}>
                  {place.description}
                </p>
              )}

              <div style={{ marginTop: 14, borderTop: '1px solid var(--line)' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '13px 0',
                    borderBottom: '1px solid var(--line)',
                    fontSize: 15,
                  }}
                >
                  <IconTicket size={20} style={{ color: 'var(--green)' }} />
                  <span>
                    {place.ticket_price_vnd !== null && place.ticket_price_vnd > 0
                      ? t.ticketAdmission(formatCurrency(place.ticket_price_vnd, locale))
                      : t.freeAdmission}
                  </span>
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '13px 0',
                    borderBottom: '1px solid var(--line)',
                    fontSize: 15,
                  }}
                >
                  <IconBuilding size={20} style={{ color: 'var(--green)' }} />
                  <span>{spaceText}</span>
                </div>
                {place.typical_duration_min > 0 && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '13px 0',
                      borderBottom: '1px solid var(--line)',
                      fontSize: 15,
                    }}
                  >
                    <IconClock size={20} style={{ color: 'var(--green)' }} />
                    <span>{t.typicalDuration(place.typical_duration_min)}</span>
                  </div>
                )}
              </div>
            </section>

            {/* Full week opening hours */}
            <section style={{ padding: '22px 20px 0' }}>
              <h2 className="h2" style={{ marginBottom: 8 }}>
                {t.openingHoursTitle}
              </h2>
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
                        padding: '5px 0',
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
                <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                  {place.opening_hours_note}
                </p>
              )}
            </section>

            {/* Menu / services */}
            <section style={{ padding: '22px 20px 0' }}>
              <h2 className="h2" style={{ marginBottom: 4 }}>
                {t.servicesMenuTitle}
              </h2>
              {menu.map((item, idx) => (
                <div
                  key={item.item_id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    gap: 16,
                    padding: '12px 0',
                    borderBottom: idx === menu.length - 1 ? 'none' : '1px solid var(--line)',
                    fontSize: 15,
                    lineHeight: 1.45,
                  }}
                >
                  <span>{item.name}</span>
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

            {/* Attribution */}
            <p style={{ margin: '18px 20px 0', fontSize: 12, lineHeight: 1.6, color: 'var(--text-muted)' }}>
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
          </>
        )}
      </div>
    </AppShell>
  );
}
