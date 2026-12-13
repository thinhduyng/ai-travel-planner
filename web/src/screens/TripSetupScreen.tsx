import { useEffect, useMemo, useState } from 'react';
import { ApiError, createManualDraft, generateAgentCandidates } from '../api';
import { AgentWorking } from '../components/AgentWorking';
import { IconChevronLeft, IconChevronRight } from '../components/Icons';
import {
  AppShell,
  ErrorNotice,
  PrivacyNote,
  SheetDialog,
  StepHeader,
} from '../components/Layout';
import { SignInForm } from '../components/SignInForm';
import { useApp } from '../context';
import {
  categoryLabel,
  formatPlacePrice,
  formatShortDate,
  getVietnamTodayIso,
  useI18n,
  weekdayFromIsoDate,
  weekdayShort,
} from '../i18n';
import { useRouter } from '../router';
import { formatShortGroupId, saveDraftTrip } from '../storage';
import type { Place, TripRequest } from '../types';

function addDays(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

function startOfIsoWeek(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun..6=Sat
  const diffToMon = day === 0 ? -6 : 1 - day;
  return addDays(isoDate, diffToMon);
}

function daysBetween(a: string, b: string): number {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round(
    (Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / (24 * 3600 * 1000),
  );
}

function buildConsecutiveDates(startIso: string, endIso: string): string[] {
  const count = Math.max(0, Math.min(6, daysBetween(startIso, endIso)));
  return Array.from({ length: count + 1 }, (_, i) => addDays(startIso, i));
}

export function TripSetupScreen({ groupId }: { groupId: string }) {
  const { me, authLoading, catalogPlaces, catalogMap, handleUnauthorized } = useApp();
  const { t, locale } = useI18n();
  const { navigate } = useRouter();

  const todayIso = useMemo(() => getVietnamTodayIso(), []);
  const defaultStart = useMemo(() => addDays(todayIso, 1), [todayIso]);
  const defaultEnd = useMemo(() => addDays(todayIso, 2), [todayIso]);

  const [weekStartIso, setWeekStartIso] = useState(() => startOfIsoWeek(defaultStart));
  const [rangeStart, setRangeStart] = useState(defaultStart);
  const [rangeEnd, setRangeEnd] = useState(defaultEnd);
  const [dailyStart, setDailyStart] = useState('08:00');
  const [dailyEnd, setDailyEnd] = useState('21:00');
  const [startPlaceId, setStartPlaceId] = useState<string>('');
  const [mode, setMode] = useState<'ai' | 'manual'>('ai');

  // Pickers
  const [startPickerOpen, setStartPickerOpen] = useState(false);
  const [startSearch, setStartSearch] = useState('');
  const [manualSearch, setManualSearch] = useState('');
  const [manualIds, setManualIds] = useState<string[]>([]);

  // Submission
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Pick Chợ Bến Thành or first catalog place by default
  useEffect(() => {
    if (!startPlaceId && catalogPlaces.length > 0) {
      const benThanh = catalogPlaces.find((p) => p.name.includes('Chợ Bến Thành'));
      setStartPlaceId((benThanh ?? catalogPlaces[0]).id);
    }
  }, [startPlaceId, catalogPlaces]);

  const weekDays = useMemo(
    () => Array.from({ length: 7 }, (_, i) => addDays(weekStartIso, i)),
    [weekStartIso],
  );

  const selectedDates = useMemo(
    () => buildConsecutiveDates(rangeStart, rangeEnd),
    [rangeStart, rangeEnd],
  );

  const monthHeader = useMemo(() => {
    const mid = weekDays[3] || weekDays[0];
    const [y, m] = mid.split('-').map(Number);
    return t.monthYear(m, y);
  }, [weekDays, t]);

  const handleDayClick = (iso: string) => {
    if (iso < todayIso) return;
    if (iso === rangeStart && iso === rangeEnd) {
      return;
    }
    if (iso < rangeStart) {
      const diff = daysBetween(iso, rangeEnd);
      if (diff <= 6) {
        setRangeStart(iso);
      } else {
        setRangeStart(iso);
        setRangeEnd(iso);
      }
      return;
    }
    if (iso > rangeEnd) {
      const diff = daysBetween(rangeStart, iso);
      if (diff <= 6) {
        setRangeEnd(iso);
      } else {
        setRangeStart(iso);
        setRangeEnd(iso);
      }
      return;
    }
    // Clicked inside existing range -> start fresh single-day selection
    setRangeStart(iso);
    setRangeEnd(iso);
  };

  const selectedStartPlace: Place | undefined = startPlaceId ? catalogMap[startPlaceId] : undefined;

  const filteredStartPlaces = useMemo(() => {
    const q = startSearch.trim().toLowerCase();
    if (!q) return catalogPlaces;
    return catalogPlaces.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.district.toLowerCase().includes(q) ||
        (p.name_en && p.name_en.toLowerCase().includes(q)),
    );
  }, [catalogPlaces, startSearch]);

  const filteredManualPlaces = useMemo(() => {
    const q = manualSearch.trim().toLowerCase();
    const list = !q
      ? catalogPlaces
      : catalogPlaces.filter(
          (p) =>
            p.name.toLowerCase().includes(q) ||
            p.district.toLowerCase().includes(q) ||
            (p.name_en && p.name_en.toLowerCase().includes(q)),
        );
    return list.slice(0, 40);
  }, [catalogPlaces, manualSearch]);

  const toggleManualPlace = (id: string) => {
    setManualIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 12) return prev;
      return [...prev, id];
    });
  };

  const timeInvalid = dailyEnd <= dailyStart;
  const shortId = formatShortGroupId(groupId);

  const handleSubmit = async () => {
    setError(null);
    if (timeInvalid) {
      setError(t.dailyHoursError);
      return;
    }
    if (!startPlaceId) {
      setError(t.errGeneric);
      return;
    }
    if (mode === 'manual' && manualIds.length === 0) {
      setError(t.manualPickEmpty);
      return;
    }

    const trip: TripRequest = {
      dates: selectedDates,
      daily_start: dailyStart,
      daily_end: dailyEnd,
      start_place_id: startPlaceId,
    };

    setSubmitting(true);
    try {
      const draft =
        mode === 'ai'
          ? await generateAgentCandidates(groupId, trip)
          : await createManualDraft(groupId, manualIds);
      saveDraftTrip(draft.id, trip);
      navigate(`/drafts/${encodeURIComponent(draft.id)}`);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
          setError(t.errUnauthorized);
        } else if (err.status === 502 || err.status === 503) {
          setError(t.errAgentUnavailable);
        } else if (err.status === 403) {
          setError(t.errForbidden);
        } else if (err.status === 404) {
          setError(t.errNotFound);
        } else {
          setError(err.message || t.errGeneric);
        }
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (submitting && mode === 'ai') {
    return <AgentWorking mode="candidates" />;
  }

  if (authLoading) {
    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-narrow" style={{ padding: 20 }}>
          <div className="skeleton" style={{ height: 44 }} />
        </div>
      </AppShell>
    );
  }

  if (!me) {
    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-narrow" style={{ padding: 20 }}>
          <h1 className="h1">{t.signInTitle}</h1>
          <div style={{ marginTop: 18 }}>
            <SignInForm />
          </div>
        </div>
      </AppShell>
    );
  }

  const rangeDisplay =
    selectedDates.length === 1
      ? formatShortDate(selectedDates[0])
      : `${formatShortDate(selectedDates[0])} → ${formatShortDate(selectedDates[selectedDates.length - 1])}`;

  return (
    <AppShell activeTab="groups" showBottomTabs={false}>
      <div className="page-narrow has-bottom-bar">
        <StepHeader
          step={1}
          contextLabel={t.newPlanForGroup(shortId)}
          backTo={`/groups/${encodeURIComponent(groupId)}`}
          isClose
        />

        <section style={{ padding: '14px 20px 0' }}>
          <h1 className="h1">{t.tripTitle}</h1>
          <div style={{ marginTop: 8 }}>
            <PrivacyNote text={t.privateDraftNote} />
          </div>
        </section>

        {error && (
          <div style={{ padding: '16px 20px 0' }}>
            <ErrorNotice message={error} />
          </div>
        )}

        {/* Departure dates (1-7 consecutive) */}
        <section style={{ padding: '24px 20px 0' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
            <h2 className="h2">{t.departureDateTitle}</h2>
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.consecutiveDaysRule}</span>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              margin: '10px 0 4px',
            }}
          >
            <button
              type="button"
              aria-label={t.prevWeek}
              onClick={() => setWeekStartIso((w) => addDays(w, -7))}
              style={{
                width: 44,
                height: 44,
                border: 0,
                background: 'transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <IconChevronLeft size={18} />
            </button>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{monthHeader}</span>
            <button
              type="button"
              aria-label={t.nextWeek}
              onClick={() => setWeekStartIso((w) => addDays(w, 7))}
              style={{
                width: 44,
                height: 44,
                border: 0,
                background: 'transparent',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <IconChevronRight size={18} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 2 }}>
            {weekDays.map((iso) => {
              const selected = selectedDates.includes(iso);
              const isPast = iso < todayIso;
              const dayNum = Number(iso.slice(8, 10));
              const wk = weekdayShort(weekdayFromIsoDate(iso), locale);
              return (
                <button
                  key={iso}
                  type="button"
                  className="day-pill"
                  disabled={isPast}
                  aria-pressed={selected}
                  onClick={() => handleDayClick(iso)}
                >
                  <small>{wk}</small>
                  <span className="tabular">{dayNum}</span>
                </button>
              );
            })}
          </div>
          <p className="tabular" style={{ margin: '10px 0 0', fontSize: 14 }}>
            <b>{rangeDisplay}</b> · {t.daysCount(selectedDates.length)}
          </p>
        </section>

        {/* Daily active hours */}
        <section style={{ padding: '24px 20px 0' }}>
          <h2 className="h2">{t.dailyHoursTitle}</h2>
          <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
            <label className="field" style={{ flex: 1 }}>
              {t.startTimeLabel}
              <input
                type="time"
                value={dailyStart}
                onChange={(e) => setDailyStart(e.target.value)}
              />
            </label>
            <label className="field" style={{ flex: 1 }}>
              {t.endTimeLabel}
              <input
                type="time"
                value={dailyEnd}
                onChange={(e) => setDailyEnd(e.target.value)}
              />
            </label>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            {timeInvalid ? t.dailyHoursError : t.dailyHoursHelp}
          </p>
        </section>

        {/* Starting place */}
        <section style={{ padding: '24px 20px 0' }}>
          <h2 className="h2">{t.startPlaceTitle}</h2>
          <div
            className="list-row"
            style={{ borderTop: '1px solid var(--line)', marginTop: 10 }}
          >
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>
                {selectedStartPlace
                  ? locale === 'en' && selectedStartPlace.name_en
                    ? selectedStartPlace.name_en
                    : selectedStartPlace.name
                  : '…'}
              </span>
              {selectedStartPlace && (
                <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: 'var(--text-muted)' }}>
                  {selectedStartPlace.district} ·{' '}
                  {categoryLabel(selectedStartPlace.category, selectedStartPlace.category_vi, locale)}
                </span>
              )}
            </span>
            <button
              type="button"
              className="btn-text"
              style={{ fontSize: 14 }}
              onClick={() => {
                setStartSearch('');
                setStartPickerOpen(true);
              }}
            >
              {t.changeBtn}
            </button>
          </div>
          <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            {t.startPlaceHelp(catalogPlaces.length || 150)}
          </p>
        </section>

        {/* Selection method: AI vs Manual */}
        <section style={{ padding: '24px 20px 0' }}>
          <h2 className="h2">{t.selectionMethodTitle}</h2>
          <div role="radiogroup" style={{ marginTop: 4 }}>
            <label className="opt-row" style={{ borderBottom: '1px solid var(--line)' }}>
              <input
                type="radio"
                name="candidate-mode"
                checked={mode === 'ai'}
                onChange={() => setMode('ai')}
              />
              <span>
                <b style={{ fontWeight: 600 }}>{t.aiModeTitle}</b>
                <br />
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.aiModeDesc}</span>
              </span>
            </label>
            <label className="opt-row">
              <input
                type="radio"
                name="candidate-mode"
                checked={mode === 'manual'}
                onChange={() => setMode('manual')}
              />
              <span>
                <b style={{ fontWeight: 600 }}>{t.manualModeTitle}</b>
                <br />
                <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.manualModeDesc}</span>
              </span>
            </label>
          </div>

          {mode === 'manual' && (
            <div
              style={{
                marginTop: 12,
                padding: 14,
                borderRadius: 14,
                background: 'var(--bg-surface)',
                border: '1px solid var(--line-card)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 10,
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 600 }}>
                  {t.manualPickCount(manualIds.length)}
                </span>
                {manualIds.length > 0 && (
                  <button
                    type="button"
                    className="btn-text"
                    style={{ fontSize: 13, minHeight: 32 }}
                    onClick={() => setManualIds([])}
                  >
                    {t.clear}
                  </button>
                )}
              </div>
              <input
                type="search"
                value={manualSearch}
                onChange={(e) => setManualSearch(e.target.value)}
                placeholder={t.searchPlacePlaceholder}
                aria-label={t.searchPlacePlaceholder}
                style={{
                  width: '100%',
                  minHeight: 44,
                  border: '1px solid var(--control-border)',
                  borderRadius: 10,
                  padding: '0 12px',
                  fontSize: 14,
                  background: '#FFFFFF',
                }}
              />
              <div style={{ maxHeight: 280, overflowY: 'auto', marginTop: 8 }}>
                {filteredManualPlaces.map((p) => {
                  const checked = manualIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className="opt-row"
                      style={{
                        borderBottom: '1px solid var(--line)',
                        padding: '10px 0',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!checked && manualIds.length >= 12}
                        onChange={() => toggleManualPlace(p.id)}
                      />
                      <span style={{ flex: 1, minWidth: 0 }}>
                        <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>
                          {locale === 'en' && p.name_en ? p.name_en : p.name}
                        </span>
                        <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)' }}>
                          {categoryLabel(p.category, p.category_vi, locale)} · {p.district} ·{' '}
                          {formatPlacePrice(p, locale)}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Bottom action bar */}
        <div className="bottom-action-bar">
          <div className="bottom-action-bar-inner">
            <button
              type="button"
              className="btn-primary"
              disabled={submitting || timeInvalid || !startPlaceId || (mode === 'manual' && manualIds.length === 0)}
              onClick={() => void handleSubmit()}
            >
              {mode === 'ai' ? t.proposePlacesBtn : t.createManualDraftBtn}
            </button>
            {mode === 'ai' && (
              <p
                style={{
                  margin: '8px 0 0',
                  textAlign: 'center',
                  fontSize: 12,
                  color: 'var(--text-muted)',
                }}
              >
                {t.waitUpTo90s}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Start place picker sheet */}
      <SheetDialog
        open={startPickerOpen}
        onClose={() => setStartPickerOpen(false)}
        titleId="start-place-picker-title"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 id="start-place-picker-title" className="font-display" style={{ margin: 0, fontSize: 20 }}>
            {t.chooseStartPlaceTitle}
          </h2>
          <button
            type="button"
            className="btn-text"
            style={{ fontSize: 14 }}
            onClick={() => setStartPickerOpen(false)}
          >
            {t.close}
          </button>
        </div>

        <input
          type="search"
          value={startSearch}
          onChange={(e) => setStartSearch(e.target.value)}
          placeholder={t.searchPlacePlaceholder}
          aria-label={t.searchPlacePlaceholder}
          style={{
            marginTop: 12,
            width: '100%',
            minHeight: 46,
            border: '1px solid var(--control-border)',
            borderRadius: 12,
            padding: '0 14px',
            fontSize: 15,
            background: '#FFFFFF',
          }}
        />

        <div style={{ marginTop: 10, maxHeight: '55dvh', overflowY: 'auto' }}>
          {filteredStartPlaces.map((p) => {
            const active = p.id === startPlaceId;
            return (
              <button
                key={p.id}
                type="button"
                className="list-row"
                style={{
                  width: '100%',
                  borderLeft: 0,
                  borderRight: 0,
                  borderTop: 0,
                  background: active ? 'var(--green-tint)' : 'transparent',
                  paddingLeft: active ? 10 : 0,
                  paddingRight: active ? 10 : 0,
                  borderRadius: active ? 10 : 0,
                  textAlign: 'left',
                }}
                onClick={() => {
                  setStartPlaceId(p.id);
                  setStartPickerOpen(false);
                }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>
                    {locale === 'en' && p.name_en ? p.name_en : p.name}
                  </span>
                  <span style={{ display: 'block', fontSize: 13, color: 'var(--text-muted)' }}>
                    {p.district} · {categoryLabel(p.category, p.category_vi, locale)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </SheetDialog>
    </AppShell>
  );
}
