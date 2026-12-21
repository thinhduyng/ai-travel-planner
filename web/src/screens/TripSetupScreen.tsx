import { useEffect, useMemo, useState } from 'react';
import { ApiError, createManualDraft, generateAgentCandidates } from '../api';
import { AgentWorking } from '../components/AgentWorking';
import {
  addDaysIso,
  buildConsecutiveDates,
  DateRangeCalendar,
} from '../components/DateRangeCalendar';
import { IconSearch } from '../components/Icons';
import {
  AppShell,
  DesktopStepHeader,
  ErrorNotice,
  PrivacyNote,
  SheetDialog,
  StepHeader,
} from '../components/Layout';
import { OsmMap } from '../components/OsmMap';
import { SignInForm } from '../components/SignInForm';
import { useApp } from '../context';
import {
  categoryLabel,
  formatPlacePrice,
  formatShortDate,
  getVietnamTodayIso,
  useI18n,
} from '../i18n';
import { useRouter } from '../router';
import { startPlanningSession } from '../planningSession';
import { formatShortGroupId, saveDraftMode, saveDraftTrip } from '../storage';
import type { Place, TripRequest } from '../types';

export function TripSetupScreen({ groupId }: { groupId: string }) {
  const { me, authLoading, catalogPlaces, catalogMap, handleUnauthorized } = useApp();
  const { t, locale } = useI18n();
  const { navigate } = useRouter();

  const todayIso = useMemo(() => getVietnamTodayIso(), []);
  const defaultStart = useMemo(() => addDaysIso(todayIso, 1), [todayIso]);
  const defaultEnd = useMemo(() => addDaysIso(todayIso, 2), [todayIso]);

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

  useEffect(() => {
    if (!startPlaceId && catalogPlaces.length > 0) {
      const benThanh = catalogPlaces.find((p) => p.name.includes('Chợ Bến Thành'));
      setStartPlaceId((benThanh ?? catalogPlaces[0]).id);
    }
  }, [startPlaceId, catalogPlaces]);

  const selectedDates = useMemo(
    () => buildConsecutiveDates(rangeStart, rangeEnd),
    [rangeStart, rangeEnd],
  );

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
    return list.slice(0, 60);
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
  const canSubmit =
    !submitting &&
    !timeInvalid &&
    Boolean(startPlaceId) &&
    (mode === 'ai' || manualIds.length > 0);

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
      saveDraftMode(draft.id, mode);
      if (mode === 'ai') saveDraftTrip(draft.id, trip);
      startPlanningSession(draft.id, mode === 'ai' ? 'agent' : 'manual', draft.run_id);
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
        <div className="page-responsive" style={{ padding: 20 }}>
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

  const renderStartPlaceCard = (showMap: boolean) => (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 className="h2">{t.startPlaceTitle}</h2>
        <button
          type="button"
          className="btn-text"
          style={{ fontSize: 14, minHeight: 36 }}
          onClick={() => {
            setStartSearch('');
            setStartPickerOpen(true);
          }}
        >
          {t.changeBtn}
        </button>
      </div>
      <div className="list-row" style={{ borderTop: '1px solid var(--line)', marginTop: 8 }}>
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
      </div>
      {showMap && selectedStartPlace && (
        <div style={{ marginTop: 12 }}>
          <OsmMap
            places={[selectedStartPlace]}
            singlePin
            height={220}
            style={{ borderRadius: 14 }}
            ariaLabel={`${t.startPlaceTitle} ${selectedStartPlace.name}`}
          />
        </div>
      )}
      <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
        {t.startPlaceHelp(catalogPlaces.length || 150)}
      </p>
    </section>
  );

  const renderManualPicker = () => (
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
      <div className="search-pill-wrap" style={{ maxWidth: 'none' }}>
        <IconSearch size={16} style={{ position: 'absolute', left: 12, color: 'var(--text-muted)' }} />
        <input
          type="search"
          value={manualSearch}
          onChange={(e) => setManualSearch(e.target.value)}
          placeholder={t.searchPlacePlaceholder}
          aria-label={t.searchPlacePlaceholder}
        />
      </div>
      <div style={{ maxHeight: 280, overflowY: 'auto', marginTop: 8 }}>
        {filteredManualPlaces.map((p) => {
          const checked = manualIds.includes(p.id);
          return (
            <label
              key={p.id}
              className="opt-row"
              style={{ borderBottom: '1px solid var(--line)', padding: '10px 0' }}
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
  );

  return (
    <AppShell activeTab="groups" showBottomTabs={false}>
      <div className="page-responsive has-bottom-bar">
        {/* Mobile Step Header */}
        <StepHeader
          step={1}
          contextLabel={t.newPlanForGroup(shortId)}
          backTo={`/groups/${encodeURIComponent(groupId)}`}
          isClose
        />
        <section className="mobile-only" style={{ padding: '14px 20px 0' }}>
          <h1 className="h1">{t.tripTitle}</h1>
          <div style={{ marginTop: 8 }}>
            <PrivacyNote text={t.privateDraftNote} />
          </div>
        </section>

        {/* Desktop Step Header (D6 v3) */}
        <DesktopStepHeader
          step={1}
          backTo={`/groups/${encodeURIComponent(groupId)}`}
          backLabel={t.groupTitle(shortId)}
          metaLine={t.breadcrumbNewPlan}
          title={t.tripTitle}
          privacyText={t.privateDraftNote}
        />

        {error && (
          <div style={{ padding: '16px 20px 0' }}>
            <ErrorNotice message={error} />
          </div>
        )}

        {/* Mobile stacked layout (M6) */}
        <div className="mobile-only" style={{ padding: '20px 20px 0', display: 'flex', flexDirection: 'column', gap: 26 }}>
          <section>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 12 }}>
              <h2 className="h2">{t.departureDateTitle}</h2>
              <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.consecutiveDaysRule}</span>
            </div>
            <DateRangeCalendar
              minDateIso={todayIso}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              maxDays={7}
              onChangeRange={(s, e) => {
                setRangeStart(s);
                setRangeEnd(e);
              }}
            />
            <p className="tabular" style={{ margin: '10px 0 0', fontSize: 14 }}>
              <b>{rangeDisplay}</b> · {t.daysCount(selectedDates.length)}
            </p>
          </section>

          <section>
            <h2 className="h2">{t.dailyHoursTitle}</h2>
            <div style={{ display: 'flex', gap: 12, marginTop: 12 }}>
              <label className="field" style={{ flex: 1 }}>
                {t.startTimeLabel}
                <input type="time" value={dailyStart} onChange={(e) => setDailyStart(e.target.value)} />
              </label>
              <label className="field" style={{ flex: 1 }}>
                {t.endTimeLabel}
                <input type="time" value={dailyEnd} onChange={(e) => setDailyEnd(e.target.value)} />
              </label>
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
              {timeInvalid ? t.dailyHoursError : t.dailyHoursHelp}
            </p>
          </section>

          {renderStartPlaceCard(false)}

          <section>
            <h2 className="h2">{t.selectionMethodTitle}</h2>
            <div role="radiogroup" style={{ marginTop: 4 }}>
              <label className="opt-row" style={{ borderBottom: '1px solid var(--line)' }}>
                <input type="radio" name="candidate-mode-m" checked={mode === 'ai'} onChange={() => setMode('ai')} />
                <span>
                  <b style={{ fontWeight: 600 }}>{t.aiModeTitle}</b>
                  <br />
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.aiModeDesc}</span>
                </span>
              </label>
              <label className="opt-row">
                <input type="radio" name="candidate-mode-m" checked={mode === 'manual'} onChange={() => setMode('manual')} />
                <span>
                  <b style={{ fontWeight: 600 }}>{t.manualModeTitle}</b>
                  <br />
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.manualModeDesc}</span>
                </span>
              </label>
            </div>
            {mode === 'manual' && renderManualPicker()}
          </section>
        </div>

        {/* Desktop 2-column white card layout (D6 v3 DesktopTripSetup) */}
        <div
          className="desktop-only-flex"
          style={{ flexWrap: 'wrap', gap: 24, marginTop: 28, alignItems: 'flex-start' }}
        >
          <section className="v3-card" style={{ flex: '3 1 520px', minWidth: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 14 }}>
              <h2 className="h2" style={{ fontSize: 20 }}>{t.departureDateTitle}</h2>
              <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>{t.consecutiveDaysRule}</span>
            </div>
            <DateRangeCalendar
              minDateIso={todayIso}
              rangeStart={rangeStart}
              rangeEnd={rangeEnd}
              maxDays={7}
              onChangeRange={(s, e) => {
                setRangeStart(s);
                setRangeEnd(e);
              }}
            />
            <p className="tabular" style={{ margin: '12px 0 0', fontSize: 15 }}>
              <b>{rangeDisplay}</b> · {t.daysCount(selectedDates.length)}
            </p>

            <h2 className="h2" style={{ marginTop: 28, fontSize: 20 }}>{t.dailyHoursTitle}</h2>
            <div style={{ display: 'flex', gap: 12, marginTop: 12, maxWidth: 420 }}>
              <label className="field" style={{ flex: 1 }}>
                {t.startTimeLabel}
                <input type="time" value={dailyStart} onChange={(e) => setDailyStart(e.target.value)} />
              </label>
              <label className="field" style={{ flex: 1 }}>
                {t.endTimeLabel}
                <input type="time" value={dailyEnd} onChange={(e) => setDailyEnd(e.target.value)} />
              </label>
            </div>
            <p style={{ margin: '8px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
              {timeInvalid ? t.dailyHoursError : t.dailyHoursHelp}
            </p>
          </section>

          <div style={{ flex: '2 1 360px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
            <div className="v3-card">{renderStartPlaceCard(true)}</div>

            <section className="v3-card">
              <h2 className="h2" style={{ fontSize: 20 }}>{t.selectionMethodTitle}</h2>
              <div role="radiogroup" style={{ marginTop: 6 }}>
                <label className="opt-row" style={{ borderBottom: '1px solid var(--line)' }}>
                  <input type="radio" name="candidate-mode-d" checked={mode === 'ai'} onChange={() => setMode('ai')} />
                  <span>
                    <b style={{ fontWeight: 600 }}>{t.aiModeTitle}</b>
                    <br />
                    <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>{t.aiModeDesc}</span>
                  </span>
                </label>
                <label className="opt-row">
                  <input type="radio" name="candidate-mode-d" checked={mode === 'manual'} onChange={() => setMode('manual')} />
                  <span>
                    <b style={{ fontWeight: 600 }}>{t.manualModeTitle}</b>
                    <br />
                    <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>{t.manualModeDesc}</span>
                  </span>
                </label>
              </div>
              {mode === 'manual' && renderManualPicker()}
            </section>

            <div>
              <button
                type="button"
                className="btn-primary"
                disabled={!canSubmit}
                onClick={() => void handleSubmit()}
              >
                {mode === 'ai' ? t.proposePlacesBtn : t.createManualDraftBtn}
              </button>
              {mode === 'ai' && (
                <p style={{ margin: '8px 0 0', textAlign: 'center', fontSize: 13, color: 'var(--text-muted)' }}>
                  {t.waitUpTo90s}
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Mobile Sticky Bottom Action Bar */}
        <div className="bottom-action-bar">
          <div className="bottom-action-bar-inner">
            <button
              type="button"
              className="btn-primary"
              disabled={!canSubmit}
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

        <div className="search-pill-wrap" style={{ marginTop: 12, maxWidth: 'none' }}>
          <IconSearch size={16} style={{ position: 'absolute', left: 12, color: 'var(--text-muted)' }} />
          <input
            type="search"
            value={startSearch}
            onChange={(e) => setStartSearch(e.target.value)}
            placeholder={t.searchPlacePlaceholder}
            aria-label={t.searchPlacePlaceholder}
          />
        </div>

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
