import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  addCheckIn,
  addPlaceReview,
  addWantToGo,
  ApiError,
  getPlaceDetail,
  listCheckIns,
  listPlaceReviews,
  listWantToGo,
  type PlaceReview,
} from '../api';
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
import { useApp } from '../context';
import { formatCurrency } from '../storage';
import type { PlaceDetailResponse } from '../types';

function formatHoursRow(periods: [string, string][] | undefined, closedText: string): string {
  if (!periods || periods.length === 0) return closedText;
  return periods.map(([open, close]) => `${open}–${close}`).join(', ');
}

export function PlaceDetailScreen({ placeId }: { placeId: string }) {
  const { t, locale } = useI18n();
  const { location, back } = useRouter();
  const { me } = useApp();
  const [data, setData] = useState<PlaceDetailResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<PlaceReview[]>([]);
  const [activityLoading, setActivityLoading] = useState(false);
  const [activityError, setActivityError] = useState<string | null>(null);
  const [wantToGo, setWantToGo] = useState(false);
  const [checkedIn, setCheckedIn] = useState(false);
  const [reviewStars, setReviewStars] = useState(5);
  const [reviewText, setReviewText] = useState('');
  const [reviewSubmitting, setReviewSubmitting] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);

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

  useEffect(() => {
    let active = true;
    setActivityLoading(true);
    setActivityError(null);
    void Promise.all([
      me ? listPlaceReviews(placeId) : Promise.resolve({ reviews: [] }),
      me ? listWantToGo() : Promise.resolve({ want_to_go: [] }),
      me ? listCheckIns() : Promise.resolve({ check_ins: [] }),
    ])
      .then(([reviewResponse, wantResponse, checkInResponse]) => {
        if (!active) return;
        setReviews(reviewResponse.reviews ?? []);
        setWantToGo(wantResponse.want_to_go.some((item) => item.place_id === placeId));
        setCheckedIn(checkInResponse.check_ins.some((item) => item.place_id === placeId));
      })
      .catch(() => {
        if (active) setActivityError(t.activityError);
      })
      .finally(() => {
        if (active) setActivityLoading(false);
      });
    return () => {
      active = false;
    };
  }, [me, placeId, t.activityError]);

  const handleWantToGo = async () => {
    if (!me || wantToGo) return;
    setActivityError(null);
    try {
      await addWantToGo(placeId);
      setWantToGo(true);
    } catch {
      setActivityError(t.activityError);
    }
  };

  const handleCheckIn = async () => {
    if (!me || checkedIn) return;
    setActivityError(null);
    try {
      await addCheckIn(placeId);
      setCheckedIn(true);
    } catch {
      setActivityError(t.activityError);
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!me || !reviewText.trim()) return;
    setReviewSubmitting(true);
    setReviewError(null);
    setReviewNotice(null);
    try {
      const created = await addPlaceReview(placeId, reviewStars, reviewText.trim());
      setReviews((prev) => [created, ...prev]);
      setReviewText('');
      setReviewNotice(locale === 'vi' ? 'Đã gửi đánh giá.' : 'Review submitted.');
    } catch (err) {
      if (err instanceof ApiError && (err.status === 403 || err.status === 409)) {
        setReviewError(
          locale === 'vi'
            ? 'Bạn cần check-in tại địa điểm này trước khi viết đánh giá.'
            : 'Check-in required before posting a review.',
        );
      } else {
        setReviewError(
          locale === 'vi' ? 'Không thể gửi đánh giá. Thử lại sau.' : 'Could not submit review.',
        );
      }
    } finally {
      setReviewSubmitting(false);
    }
  };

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

  const renderPhotos = () => {
    const photos = place?.photos ?? [];
    if (!place || photos.length === 0) return null;
    return (
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: photos.length > 1 ? 'repeat(auto-fit, minmax(220px, 1fr))' : '1fr',
          gap: 12,
          marginTop: 18,
        }}
      >
        {photos.map((url, index) => (
          <img
            key={`${place.id}-photo-${index}`}
            src={url}
            alt={`${title} (${index + 1})`}
            loading="lazy"
            style={{
              width: '100%',
              height: photos.length > 1 ? 210 : 260,
              objectFit: 'cover',
              borderRadius: 16,
              border: '1px solid var(--line)',
              display: 'block',
            }}
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        ))}
      </div>
    );
  };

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

  const renderActivity = () => (
    <section className="v3-card" aria-labelledby="place-activity-title">
      <h2 id="place-activity-title" className="h2" style={{ marginBottom: 12 }}>
        {t.placeActivityTitle}
      </h2>
      {!me ? (
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t.activitySignIn}</p>
      ) : (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="btn-outline" onClick={() => void handleWantToGo()} disabled={wantToGo}>
            {wantToGo ? t.wantToGoAdded : t.addWantToGo}
          </button>
          <button type="button" className="btn-outline" onClick={() => void handleCheckIn()} disabled={checkedIn}>
            {checkedIn ? t.checkInAdded : t.checkIn}
          </button>
        </div>
      )}
      {activityLoading && <p style={{ margin: '12px 0 0', color: 'var(--text-muted)' }}>{t.activityLoading}</p>}
      {activityError && <p role="alert" style={{ margin: '12px 0 0', color: 'var(--danger)' }}>{activityError}</p>}
      <h3 className="h3" style={{ margin: '20px 0 8px' }}>{t.reviewsTitle}</h3>
      {me && (
        <form onSubmit={(e) => void handleSubmitReview(e)} style={{ marginBottom: 14 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
            <label htmlFor="review-stars" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              {locale === 'vi' ? 'Số sao' : 'Rating'}
            </label>
            <select
              id="review-stars"
              value={reviewStars}
              onChange={(e) => setReviewStars(Number(e.target.value))}
              style={{
                border: '1px solid var(--control-border)',
                borderRadius: 8,
                padding: '6px 10px',
                background: '#FFFFFF',
                fontSize: 14,
              }}
            >
              {[5, 4, 3, 2, 1].map((s) => (
                <option key={s} value={s}>
                  {'★'.repeat(s)} ({s}/5)
                </option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <input
              type="text"
              maxLength={500}
              value={reviewText}
              onChange={(e) => setReviewText(e.target.value)}
              placeholder={
                locale === 'vi'
                  ? 'Chia sẻ trải nghiệm (cần check-in trước)...'
                  : 'Write a review (requires check-in)...'
              }
              style={{
                flex: 1,
                minHeight: 42,
                border: '1px solid var(--control-border)',
                borderRadius: 10,
                padding: '0 12px',
                fontSize: 14,
                background: '#FFFFFF',
              }}
            />
            <button
              type="submit"
              className="btn-primary btn-primary-sm"
              style={{ minHeight: 42, padding: '0 16px' }}
              disabled={reviewSubmitting || !reviewText.trim()}
            >
              {locale === 'vi' ? 'Gửi' : 'Post'}
            </button>
          </div>
          {reviewError && (
            <p role="alert" style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--danger)' }}>
              {reviewError}
            </p>
          )}
          {reviewNotice && (
            <p role="status" style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--green)' }}>
              {reviewNotice}
            </p>
          )}
        </form>
      )}
      {reviews.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>{t.noReviews}</p>
      ) : (
        reviews.map((review) => (
          <div key={review.id} style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
            <div aria-label={`${review.stars}/5`}>{'★'.repeat(review.stars)}{'☆'.repeat(5 - review.stars)}</div>
            <p style={{ margin: '4px 0 0' }}>{review.text}</p>
          </div>
        ))
      )}
    </section>
  );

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
              {renderPhotos()}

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
            <div style={{ padding: '18px 20px 0' }}>{renderActivity()}</div>
            <div style={{ padding: '18px 20px 0' }}>{renderSources()}</div>
          </div>

          {/* ==================== DESKTOP LAYOUT (D2 v3 DesktopPlace) ==================== */}
          <main className="desktop-only page-wide" style={{ padding: '28px 32px 56px' }}>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
              <button
                type="button"
                onClick={() => back('/explore')}
                style={{
                  border: 0,
                  background: 'transparent',
                  padding: 0,
                  color: 'var(--text-muted)',
                  fontSize: 14,
                }}
              >
                {t.navExplore}
              </button>
              {' / '}
              <b style={{ color: 'var(--green)' }}>{title}</b>
            </p>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 40, marginTop: 22, alignItems: 'flex-start' }}>
              {/* Left column: place info + 2-column Hours & Menu white cards */}
              <div style={{ flex: '3 1 560px', minWidth: 0 }}>
                <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
                  {categoryLabel(place.category, place.category_vi, locale)} · {place.district}
                </p>
                <h1 className="font-display" style={{ margin: '6px 0 0', fontSize: 48, lineHeight: 1.1 }}>
                  {title}
                </h1>
                {locale === 'en' && place.name_en && place.name_en !== place.name && (
                  <p style={{ margin: '4px 0 0', fontSize: 15, color: 'var(--text-muted)' }}>
                    {place.name}
                  </p>
                )}
                <p style={{ margin: '10px 0 0', fontSize: 16, color: 'var(--text-muted)' }}>
                  {place.address}
                </p>

                {place.description && (
                  <p style={{ margin: '14px 0 0', fontSize: 15, lineHeight: 1.6 }}>
                    {place.description}
                  </p>
                )}
                {renderPhotos()}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px 28px', marginTop: 18, fontSize: 15 }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <IconTicket size={20} style={{ color: 'var(--green)' }} />
                    <span>
                      {place.ticket_price_vnd !== null && place.ticket_price_vnd > 0
                        ? t.ticketAdmission(formatCurrency(place.ticket_price_vnd, locale))
                        : t.freeAdmission}
                    </span>
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <IconBuilding size={20} style={{ color: 'var(--green)' }} />
                    <span>{spaceText}</span>
                  </span>
                  {place.typical_duration_min > 0 && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      <IconClock size={20} style={{ color: 'var(--green)' }} />
                      <span>{t.typicalDuration(place.typical_duration_min)}</span>
                    </span>
                  )}
                </div>

                {place.interests && place.interests.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 14 }}>
                    {place.interests.map((tag) => (
                      <span key={tag} className="kind-tag" style={{ padding: '4px 10px', fontSize: 12 }}>
                        {interestLabel(tag, locale)}
                      </span>
                    ))}
                  </div>
                )}

                {/* Side-by-side Hours & Menu white cards */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
                    gap: 24,
                    marginTop: 32,
                  }}
                >
                  <section className="v3-card">{renderOpeningHours()}</section>
                  <section className="v3-card">{renderMenu()}</section>
                  {renderActivity()}
                </div>
              </div>

              {/* Right sticky sidebar: 420px OpenFreeMap + Sources */}
              <aside className="sticky-col" style={{ flex: '2 1 340px', minWidth: 0 }}>
                <OsmMap
                  places={[place]}
                  singlePin
                  height={420}
                  style={{ borderRadius: 20 }}
                  ariaLabel={`${t.mapBtn} ${place.name}`}
                />
                <div style={{ marginTop: 14 }}>{renderSources()}</div>
                <div style={{ marginTop: 8 }}>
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
              </aside>
            </div>
          </main>
        </>
      )}
    </AppShell>
  );
}
