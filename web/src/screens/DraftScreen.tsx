import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ApiError,
  confirmCandidates,
  generateAgentSchedule,
  getDraft,
  getGroup,
  saveDraft,
  updateDraftSchedule,
} from '../api';
import { AgentWorking } from '../components/AgentWorking';
import { ConflictDialog, type ConflictInfo } from '../components/ConflictDialog';
import {
  CategoryIcon,
  IconMap,
  IconMinus,
  IconPin,
  IconPlus,
  IconRain,
  IconRoute,
  IconSearch,
  IconTrash,
  IconWarning,
} from '../components/Icons';
import {
  AppShell,
  DesktopStepHeader,
  ErrorNotice,
  PrivacyNote,
  SheetDialog,
  StepHeader,
  WarningBlock,
} from '../components/Layout';
import { OsmMap, type MapMarkerItem } from '../components/OsmMap';
import { SignInForm } from '../components/SignInForm';
import { useApp } from '../context';
import {
  buildVietnamRfc3339,
  categoryLabel,
  diffMinutesRfc3339,
  extractHHMM,
  extractIsoDate,
  formatDateRange,
  formatDayHeading,
  formatPlacePrice,
  getVietnamTodayIso,
  translateAgentWarning,
  translateViolationMessage,
  useI18n,
} from '../i18n';
import { Link, useRouter } from '../router';
import {
  finishPlanningSession,
  recordPlanningEdit,
  recordPlanningViolations,
} from '../planningSession';
import { candidateConfirmationAction } from '../planningMode';
import {
  formatCurrency,
  formatShortGroupId,
  loadDraftMode,
  loadDraftTrip,
  rememberSavedPlan,
  saveDraftTrip,
} from '../storage';
import type {
  Draft,
  Group,
  MenuItem,
  Place,
  Selection,
  Stop,
  TripRequest,
  Violation,
} from '../types';

function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

interface StopEditorState {
  stopIndex: number;
  date: string;
  startHHMM: string;
  endHHMM: string;
  selections: Selection[];
}

export function DraftScreen({ draftId, groupId: _groupId }: { draftId: string; groupId?: string }) {
  const {
    me,
    authLoading,
    catalogPlaces,
    catalogMap,
    placeDetails,
    getPlaceDetailCached,
    handleUnauthorized,
  } = useApp();
  const { t, locale } = useI18n();
  const { navigate } = useRouter();

  const [draft, setDraft] = useState<Draft | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [trip, setTrip] = useState<TripRequest | null>(() => loadDraftTrip(draftId));
  const [planningMode] = useState(() => loadDraftMode(draftId) ?? 'ai');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Step 2 candidate marks: 'pin' | 'rm' (mutually exclusive -> never overlap)
  const [marks, setMarks] = useState<Record<string, 'pin' | 'rm'>>({});
  const [hoveredCandidateId, setHoveredCandidateId] = useState<string | null>(null);
  const [confirmingCandidates, setConfirmingCandidates] = useState(false);

  // Agent scheduling waiting overlay
  const [schedulingWithAgent, setSchedulingWithAgent] = useState(false);
  const [manualReviewMode, setManualReviewMode] = useState(false);

  // Step 3 review state
  const [activeDayIndex, setActiveDayIndex] = useState(0);
  const [showRouteMap, setShowRouteMap] = useState(false);
  const [editor, setEditor] = useState<StopEditorState | null>(null);
  const [savingSchedule, setSavingSchedule] = useState(false);

  // Add place sheet
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addTargetDate, setAddTargetDate] = useState('');
  const [addStartTime, setAddStartTime] = useState('09:00');
  const [addEndTime, setAddEndTime] = useState('10:30');
  const [addSearch, setAddSearch] = useState('');
  const [addSelectedPlaceId, setAddSelectedPlaceId] = useState('');

  // Final Save state (idempotent version reuse)
  const [savingPlan, setSavingPlan] = useState(false);
  const saveVersionLockRef = useRef<number | null>(null);

  // 409 Conflict Dialog
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);
  const [loadingLatest, setLoadingLatest] = useState(false);

  const loadDraftAndGroup = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    setError(null);
    try {
      const d = await getDraft(draftId);
      setDraft(d);
      const nextMarks: Record<string, 'pin' | 'rm'> = {};
      for (const id of d.pinned ?? []) nextMarks[id] = 'pin';
      for (const id of d.removed ?? []) nextMarks[id] = 'rm';
      setMarks(nextMarks);

      try {
        const g = await getGroup(d.group_id);
        setGroup(g);
      } catch {
        // Group may still load or be unavailable transiently
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
        } else if (err.status === 403) {
          setError(t.errForbidden);
        } else if (err.status === 404) {
          setError(t.errNotFound);
        } else {
          setError(t.errServiceUnavailable);
        }
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setLoading(false);
    }
  }, [draftId, me, handleUnauthorized, t.errForbidden, t.errGeneric, t.errNotFound, t.errServiceUnavailable]);

  useEffect(() => {
    if (me && !authLoading) {
      void loadDraftAndGroup();
    }
  }, [me, authLoading, loadDraftAndGroup]);

  useEffect(() => {
    const stops = draft?.stops ?? [];
    const ids = new Set(stops.map((s) => s.place_id));
    for (const pid of ids) {
      if (!placeDetails[pid]) {
        void getPlaceDetailCached(pid).catch(() => {});
      }
    }
  }, [draft?.stops, placeDetails, getPlaceDetailCached]);

  useEffect(() => {
    if (addSelectedPlaceId && !placeDetails[addSelectedPlaceId]) {
      void getPlaceDetailCached(addSelectedPlaceId).catch(() => {});
    }
  }, [addSelectedPlaceId, placeDetails, getPlaceDetailCached]);

  const effectiveTrip = useMemo<TripRequest>(() => {
    if (trip) return trip;
    const tomorrow = addDaysIso(getVietnamTodayIso(), 1);
    const defaultStart =
      catalogPlaces.find((p) => p.name.includes('Chợ Bến Thành'))?.id ||
      catalogPlaces[0]?.id ||
      '';
    return {
      dates: [tomorrow],
      daily_start: '08:00',
      daily_end: '21:00',
      start_place_id: defaultStart,
    };
  }, [trip, catalogPlaces]);

  const lowestPersonalCap = useMemo(() => {
    if (!group) return null;
    const caps = group.members
      .map((m) => m.cap_vnd)
      .filter((c): c is number => c !== null && c !== undefined);
    return caps.length > 0 ? Math.min(...caps) : null;
  }, [group]);

  const openConflict = async (attemptedSummary: string, oldVersion: number) => {
    let latestVersion: number | undefined;
    try {
      const latest = await getDraft(draftId);
      latestVersion = latest.version;
    } catch {
      latestVersion = undefined;
    }
    setConflict({
      attemptedSummary,
      currentVersion: oldVersion,
      latestVersion,
    });
  };

  const handleUseLatest = async () => {
    setLoadingLatest(true);
    try {
      const latest = await getDraft(draftId);
      setDraft(latest);
      setEditor(null);
      saveVersionLockRef.current = null;
      const nextMarks: Record<string, 'pin' | 'rm'> = {};
      for (const id of latest.pinned ?? []) nextMarks[id] = 'pin';
      for (const id of latest.removed ?? []) nextMarks[id] = 'rm';
      setMarks(nextMarks);
      setConflict(null);
    } catch {
      setError(t.errServiceUnavailable);
      setConflict(null);
    } finally {
      setLoadingLatest(false);
    }
  };

  const toggleMark = (placeId: string, kind: 'pin' | 'rm') => {
    setMarks((prev) => {
      const next = { ...prev };
      if (next[placeId] === kind) {
        delete next[placeId];
      } else {
        next[placeId] = kind;
      }
      return next;
    });
  };

  const runAgentScheduling = async (currentDraft: Draft, reqTrip: TripRequest) => {
    setSchedulingWithAgent(true);
    setError(null);
    saveDraftTrip(currentDraft.id, reqTrip);
    setTrip(reqTrip);
    try {
      const scheduled = await generateAgentSchedule(
        currentDraft.id,
        currentDraft.version,
        reqTrip,
      );
      setDraft(scheduled);
      setManualReviewMode(false);
      setActiveDayIndex(0);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
        } else if (err.status === 409) {
          await openConflict(t.generateScheduleBtn, currentDraft.version);
        } else if (err.status === 502 || err.status === 503) {
          setError(t.errAgentUnavailable);
        } else {
          setError(err.message || t.errGeneric);
        }
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setSchedulingWithAgent(false);
    }
  };

  const handleConfirmCandidates = async () => {
    if (!draft || confirmingCandidates) return;
    const pinned = draft.candidates.filter((id) => marks[id] === 'pin');
    const removed = draft.candidates.filter((id) => marks[id] === 'rm');

    setConfirmingCandidates(true);
    setError(null);
    try {
      const confirmed = await confirmCandidates(draft.id, draft.version, pinned, removed);
      setDraft(confirmed);
      const hasValidTrip = Boolean(trip && trip.start_place_id && trip.dates.length > 0);
      const nextAction = candidateConfirmationAction(planningMode, hasValidTrip);
      if (nextAction === 'edit') {
        setManualReviewMode(true);
        return;
      }
      if (nextAction === 'schedule' && trip) {
        setConfirmingCandidates(false);
        await runAgentScheduling(confirmed, trip);
        return;
      }
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
        } else if (err.status === 409) {
          await openConflict(
            `${t.pinnedCount(pinned.length)} · ${t.removedCount(removed.length)}`,
            draft.version,
          );
        } else {
          setError(err.message || t.errGeneric);
        }
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setConfirmingCandidates(false);
    }
  };

  const placeName = useCallback(
    (pid: string): string => {
      const p = catalogMap[pid] ?? placeDetails[pid]?.place;
      if (!p) return pid;
      return locale === 'en' && p.name_en ? p.name_en : p.name;
    },
    [catalogMap, placeDetails, locale],
  );

  const openStopEditor = async (stopIndex: number) => {
    if (!draft) return;
    const stop = (draft.stops ?? [])[stopIndex];
    if (!stop) return;
    if (!placeDetails[stop.place_id]) {
      try {
        await getPlaceDetailCached(stop.place_id);
      } catch {
        // fallback handled
      }
    }
    setEditor({
      stopIndex,
      date: extractIsoDate(stop.start),
      startHHMM: extractHHMM(stop.start),
      endHHMM: extractHHMM(stop.end),
      selections: stop.selections.map((s) => ({ ...s })),
    });
  };

  const commitStopsUpdate = async (nextStops: Stop[], changeSummary: string) => {
    if (!draft) return;
    setSavingSchedule(true);
    setError(null);
    try {
      const updated = await updateDraftSchedule(draft.id, draft.version, nextStops);
      recordPlanningEdit(draft.id, updated.result?.violations?.length ?? 0);
      setDraft(updated);
      setEditor(null);
      setAddSheetOpen(false);
      saveVersionLockRef.current = null;
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
        } else if (err.status === 409) {
          await openConflict(changeSummary, draft.version);
        } else {
          setError(err.message || t.errGeneric);
        }
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleSaveStopEditor = async () => {
    if (!draft || !editor) return;
    const stops = [...(draft.stops ?? [])];
    const current = stops[editor.stopIndex];
    if (!current) return;
    const prevStart = extractHHMM(current.start);
    const updatedStop: Stop = {
      place_id: current.place_id,
      start: buildVietnamRfc3339(editor.date, editor.startHHMM),
      end: buildVietnamRfc3339(editor.date, editor.endHHMM),
      selections: editor.selections.filter((s) => s.quantity > 0 && s.item_id),
    };
    stops[editor.stopIndex] = updatedStop;
    const sorted = stops.sort((a, b) => a.start.localeCompare(b.start));
    const summary = `${t.stopLabel(editor.stopIndex + 1)} · ${placeName(current.place_id)}: ${prevStart} → ${editor.startHHMM}`;
    await commitStopsUpdate(sorted, summary);
  };

  const handleRemoveStop = async (stopIndex: number) => {
    if (!draft) return;
    const stops = [...(draft.stops ?? [])];
    const removedStop = stops[stopIndex];
    if (!removedStop) return;
    stops.splice(stopIndex, 1);
    const summary = `${t.removeStopBtn} · ${placeName(removedStop.place_id)}`;
    await commitStopsUpdate(stops, summary);
  };

  const openAddPlaceSheet = (isoDate: string) => {
    setAddTargetDate(isoDate);
    setAddStartTime('10:00');
    setAddEndTime('11:30');
    setAddSearch('');
    const nonRemovedCandidates = (draft?.candidates ?? []).filter(
      (id) => !(draft?.removed ?? []).includes(id),
    );
    setAddSelectedPlaceId(nonRemovedCandidates[0] || catalogPlaces[0]?.id || '');
    setAddSheetOpen(true);
  };

  const handleConfirmAddPlace = async () => {
    if (!draft || !addSelectedPlaceId) return;
    let menu: MenuItem[] = placeDetails[addSelectedPlaceId]?.menu ?? [];
    let placeObj: Place | undefined =
      placeDetails[addSelectedPlaceId]?.place ?? catalogMap[addSelectedPlaceId];
    if (menu.length === 0) {
      try {
        const detail = await getPlaceDetailCached(addSelectedPlaceId);
        menu = detail.menu;
        placeObj = detail.place;
      } catch {
        menu = [];
      }
    }

    const defaultItem =
      (placeObj && placeObj.ticket_price_vnd && placeObj.ticket_price_vnd > 0
        ? menu.find((m) => m.kind === 'ticket' && m.price_vnd !== null)
        : undefined) ||
      menu.find((m) => m.price_vnd !== null) ||
      menu[0];

    const memberIds =
      group?.members.map((m) => m.member_id) ?? (me ? [me.id] : []);
    const selections: Selection[] = defaultItem
      ? memberIds.map((member_id) => ({
          member_id,
          item_id: defaultItem.item_id,
          quantity: 1,
        }))
      : [];

    const newStop: Stop = {
      place_id: addSelectedPlaceId,
      start: buildVietnamRfc3339(addTargetDate, addStartTime),
      end: buildVietnamRfc3339(addTargetDate, addEndTime),
      selections,
    };

    const nextStops = [...(draft.stops ?? []), newStop].sort((a, b) =>
      a.start.localeCompare(b.start),
    );
    await commitStopsUpdate(
      nextStops,
      `${t.addPlaceBtn}: ${placeName(addSelectedPlaceId)} (${addStartTime}–${addEndTime})`,
    );
  };

  const handleFinalSave = async () => {
    if (!draft || savingPlan) return;
    const versionToUse = saveVersionLockRef.current ?? draft.version;
    saveVersionLockRef.current = versionToUse;
    setSavingPlan(true);
    setError(null);
    try {
      const plan = await saveDraft(draft.id, versionToUse);
      finishPlanningSession(
        draft.id,
        loadDraftMode(draft.id) === 'manual' ? 'manual' : 'agent',
        plan.run_id || draft.run_id,
      );
      const stopDates = Array.from(new Set(plan.stops.map((s) => extractIsoDate(s.start)))).sort();
      const summary = `${formatDateRange(stopDates)} · ${t.daysCount(Math.max(1, stopDates.length))} · ${t.dayStopsCount(plan.stops.length)}`;
      rememberSavedPlan(plan.group_id, plan.id, summary);
      navigate(
        `/groups/${encodeURIComponent(plan.group_id)}/plans/${encodeURIComponent(plan.id)}`,
        { replace: true },
      );
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
        } else if (err.status === 422) {
          saveVersionLockRef.current = null;
          recordPlanningViolations(draft.id, err.details?.length ?? 0);
          setDraft((prev) =>
            prev
              ? {
                  ...prev,
                  result: {
                    ...prev.result,
                    violations: err.details,
                  },
                }
              : prev,
          );
        } else if (err.status === 409) {
          saveVersionLockRef.current = null;
          await openConflict(t.saveAndShareBtn, versionToUse);
        } else {
          saveVersionLockRef.current = null;
          setError(err.message || t.errServiceUnavailable);
        }
      } else {
        saveVersionLockRef.current = null;
        setError(t.errGeneric);
      }
    } finally {
      setSavingPlan(false);
    }
  };

  if (schedulingWithAgent && draft) {
    const keptCount = draft.candidates.length - (draft.removed?.length ?? 0);
    return <AgentWorking mode="schedule" placeCount={Math.max(1, keptCount)} />;
  }

  if (authLoading || (loading && !draft)) {
    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-responsive" style={{ padding: 20 }}>
          <div className="skeleton" style={{ height: 32, width: '50%' }} />
          <div className="skeleton" style={{ height: 120, marginTop: 18 }} />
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

  if (!draft) {
    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-narrow" style={{ padding: 20 }}>
          <ErrorNotice message={error || t.errNotFound} onRetry={() => void loadDraftAndGroup()} />
          <div style={{ marginTop: 16 }}>
            <Link to="/groups" className="btn-outline">
              {t.navGroups}
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const shortGroupId = formatShortGroupId(draft.group_id);

  // ==================== STEP 2: CANDIDATES (M7 + Desktop 2-col with OpenFreeMap) ====================
  if (draft.state === 'candidates_pending') {
    const pinnedCount = draft.candidates.filter((id) => marks[id] === 'pin').length;
    const removedCount = draft.candidates.filter((id) => marks[id] === 'rm').length;
    const remainingCount = draft.candidates.length - removedCount;

    const candidateMarkers: MapMarkerItem[] = draft.candidates
      .map((pid, idx) => {
        const p = catalogMap[pid];
        if (!p) return null;
        const m = marks[pid];
        return {
          id: pid,
          lat: p.lat,
          lon: p.lon,
          label: String(idx + 1),
          title: locale === 'en' && p.name_en ? p.name_en : p.name,
          subtitle: `${categoryLabel(p.category, p.category_vi, locale)} · ${p.district}`,
          href: `/places/${encodeURIComponent(pid)}`,
          tone: m === 'pin' ? 'pinned' : m === 'rm' ? 'removed' : 'default',
        } as MapMarkerItem;
      })
      .filter((x): x is MapMarkerItem => x !== null);

    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-responsive has-bottom-bar">
          <StepHeader
            step={2}
            contextLabel={t.newPlanForGroup(shortGroupId)}
            backTo={`/groups/${encodeURIComponent(draft.group_id)}/new`}
          />

          <section className="mobile-only" style={{ padding: '14px 20px 0' }}>
            <h1 className="h1">{t.candidatesTitle(draft.candidates.length)}</h1>
            <p style={{ margin: '8px 0 0', fontSize: 14, lineHeight: 1.5, color: 'var(--text-muted)' }}>
              {t.candidatesDesc}
            </p>
            <div style={{ marginTop: 10 }}>
              <PrivacyNote text={t.draftStillPrivate} />
            </div>
          </section>

          <DesktopStepHeader
            step={2}
            backTo={`/groups/${encodeURIComponent(draft.group_id)}/new`}
            backLabel={t.groupTitle(shortGroupId)}
            metaLine={t.breadcrumbNewPlan}
            title={t.candidatesTitle(draft.candidates.length)}
            privacyText={t.privateDraftNote}
          />

          <div className="desktop-only-flex" style={{ justifyContent: 'space-between', alignItems: 'center', gap: 16 }}>
            <p style={{ margin: 0, fontSize: 16, color: 'var(--text-muted)' }}>{t.candidatesDesc}</p>
            <button
              type="button"
              className={`chip chip-bold ${showRouteMap ? 'chip-active' : ''}`}
              onClick={() => setShowRouteMap((v) => !v)}
            >
              <IconMap size={16} />
              {showRouteMap ? t.hideRouteMap : t.mapBtn}
            </button>
          </div>

          {draft.warning && (
            <div style={{ marginTop: 18, padding: '0 20px' }}>
              <WarningBlock message={translateAgentWarning(draft.warning, locale)} />
            </div>
          )}

          {error && (
            <div style={{ marginTop: 14, padding: '0 20px' }}>
              <ErrorNotice message={error} />
            </div>
          )}

          {/* Mobile list (M7) */}
          <section className="mobile-only" aria-label={t.step2Label} style={{ padding: '6px 20px 0' }}>
            {draft.candidates.map((pid) => {
              const p = catalogMap[pid];
              const m = marks[pid];
              const isPinned = m === 'pin';
              const isRemoved = m === 'rm';
              const title = p ? (locale === 'en' && p.name_en ? p.name_en : p.name) : pid;
              const meta = p
                ? `${categoryLabel(p.category, p.category_vi, locale)} · ${p.district} · ${formatPlacePrice(p, locale)}`
                : '';
              return (
                <div
                  key={pid}
                  style={{
                    display: 'flex',
                    gap: 12,
                    padding: '14px 0',
                    borderBottom: '1px solid var(--line)',
                  }}
                >
                  <span className="icon-circle" style={{ opacity: isRemoved ? 0.5 : 1 }}>
                    <CategoryIcon category={p?.category ?? 'landmark'} size={18} />
                  </span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ opacity: isRemoved ? 0.5 : 1 }}>
                      <Link
                        to={`/places/${encodeURIComponent(pid)}`}
                        target="_blank"
                        style={{
                          display: 'block',
                          fontSize: 16,
                          fontWeight: 600,
                          color: 'var(--text)',
                          textDecoration: isRemoved ? 'line-through' : 'none',
                        }}
                      >
                        {title}
                      </Link>
                      {meta && (
                        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: 'var(--text-muted)' }}>
                          {meta}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        aria-pressed={isPinned}
                        className={`chip ${isPinned ? 'chip-ochre' : ''}`}
                        style={{ minHeight: 36, padding: '0 12px', fontSize: 13, fontWeight: 600 }}
                        onClick={() => toggleMark(pid, 'pin')}
                      >
                        <IconPin size={15} />
                        {isPinned ? t.pinnedLabel : t.pinPlace}
                      </button>
                      <button
                        type="button"
                        aria-pressed={isRemoved}
                        className="chip"
                        style={{ minHeight: 36, padding: '0 12px', fontSize: 13, fontWeight: 600 }}
                        onClick={() => toggleMark(pid, 'rm')}
                      >
                        {isRemoved ? t.undo : t.removePlace}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>

          {/* Desktop v3 Card Grid (D7 DesktopCandidates) + optional OpenFreeMap */}
          <div className="desktop-only" style={{ marginTop: 20 }}>
            {showRouteMap && candidateMarkers.length > 0 && (
              <div style={{ marginBottom: 22 }}>
                <OsmMap
                  markers={candidateMarkers}
                  selectedId={hoveredCandidateId}
                  onSelectMarker={(id) => setHoveredCandidateId(id)}
                  height={320}
                  style={{ borderRadius: 20 }}
                  ariaLabel={t.candidatesTitle(draft.candidates.length)}
                />
              </div>
            )}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))',
                gap: 18,
              }}
            >
              {draft.candidates.map((pid) => {
                const p = catalogMap[pid];
                const m = marks[pid];
                const isPinned = m === 'pin';
                const isRemoved = m === 'rm';
                const title = p ? (locale === 'en' && p.name_en ? p.name_en : p.name) : pid;
                const meta = p
                  ? `${categoryLabel(p.category, p.category_vi, locale)} · ${p.district} · ${formatPlacePrice(p, locale)}`
                  : '';
                return (
                  <div
                    key={pid}
                    onMouseEnter={() => setHoveredCandidateId(pid)}
                    style={{
                      background: '#FFFFFF',
                      border: isPinned ? '2px solid var(--ochre)' : '1px solid var(--line)',
                      borderRadius: 18,
                      overflow: 'hidden',
                      display: 'flex',
                      flexDirection: 'column',
                    }}
                  >
                    <span
                      className="tile-soft-bg"
                      style={{
                        height: 96,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        opacity: isRemoved ? 0.5 : 1,
                      }}
                    >
                      <span
                        style={{
                          width: 46,
                          height: 46,
                          borderRadius: '50%',
                          background: '#FFFFFF',
                          color: 'var(--green)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <CategoryIcon category={p?.category ?? 'landmark'} size={22} />
                      </span>
                    </span>
                    <div
                      style={{
                        padding: '14px 16px 16px',
                        flex: 1,
                        display: 'flex',
                        flexDirection: 'column',
                      }}
                    >
                      <div style={{ flex: 1, opacity: isRemoved ? 0.5 : 1 }}>
                        <Link
                          to={`/places/${encodeURIComponent(pid)}`}
                          target="_blank"
                          style={{
                            display: 'block',
                            fontSize: 16,
                            fontWeight: 600,
                            color: 'var(--text)',
                            textDecoration: isRemoved ? 'line-through' : 'none',
                          }}
                        >
                          {title}
                        </Link>
                        {meta && (
                          <span style={{ display: 'block', marginTop: 3, fontSize: 13, color: 'var(--text-muted)' }}>
                            {meta}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                        <button
                          type="button"
                          aria-pressed={isPinned}
                          className={`chip ${isPinned ? 'chip-ochre' : ''}`}
                          style={{ minHeight: 36, padding: '0 12px', fontSize: 13, fontWeight: 600 }}
                          onClick={() => toggleMark(pid, 'pin')}
                        >
                          <IconPin size={15} />
                          {isPinned ? t.pinnedLabel : t.pinPlace}
                        </button>
                        <button
                          type="button"
                          aria-pressed={isRemoved}
                          className="chip"
                          style={{ minHeight: 36, padding: '0 12px', fontSize: 13, fontWeight: 600 }}
                          onClick={() => toggleMark(pid, 'rm')}
                        >
                          {isRemoved ? t.undo : t.removePlace}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom white summary/confirm card */}
            <div
              className="v3-card"
              style={{
                marginTop: 28,
                padding: '20px 24px',
                display: 'flex',
                flexWrap: 'wrap',
                gap: 16,
                alignItems: 'center',
              }}
            >
              <div style={{ flex: 1, minWidth: 260 }}>
                <p style={{ margin: 0, fontSize: 16 }}>
                  <b>{t.pinnedCount(pinnedCount)}</b> · {t.removedCount(removedCount)} ·{' '}
                  <span style={{ color: 'var(--text-muted)' }}>{t.remainingCount(remainingCount)}</span>
                </p>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                  {t.confirmStep1Note}
                </p>
              </div>
              <button
                type="button"
                className="btn-primary"
                style={{ width: 'auto', padding: '0 26px' }}
                disabled={confirmingCandidates || remainingCount === 0}
                onClick={() => void handleConfirmCandidates()}
              >
                {t.confirmAndSchedule}
              </button>
            </div>
          </div>

          {/* Mobile Sticky Bottom Action Bar */}
          <div className="bottom-action-bar">
            <div className="bottom-action-bar-inner">
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 13,
                  marginBottom: 10,
                }}
              >
                <span>
                  <b>{t.pinnedCount(pinnedCount)}</b> · {t.removedCount(removedCount)}
                </span>
                <span style={{ color: 'var(--text-muted)' }}>
                  {t.remainingCount(remainingCount)}
                </span>
              </div>
              <button
                type="button"
                className="btn-primary"
                disabled={confirmingCandidates || remainingCount === 0}
                onClick={() => void handleConfirmCandidates()}
              >
                {t.confirmAndSchedule}
              </button>
              <p
                style={{
                  margin: '8px 0 0',
                  textAlign: 'center',
                  fontSize: 12,
                  color: 'var(--text-muted)',
                }}
              >
                {t.confirmStep1Note}
              </p>
            </div>
          </div>
        </div>

        <ConflictDialog
          conflict={conflict}
          loadingLatest={loadingLatest}
          onUseLatest={() => void handleUseLatest()}
          onClose={() => setConflict(null)}
        />
      </AppShell>
    );
  }

  // ==================== SCHEDULE PENDING ====================
  if (draft.state === 'schedule_pending' && !manualReviewMode) {
    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-responsive" style={{ paddingBottom: 40 }}>
          <StepHeader
            step={2}
            contextLabel={t.newPlanForGroup(shortGroupId)}
            backTo={`/groups/${encodeURIComponent(draft.group_id)}`}
          />
          <DesktopStepHeader
            step={2}
            backTo={`/groups/${encodeURIComponent(draft.group_id)}`}
            backLabel={t.groupTitle(shortGroupId)}
            metaLine={t.newPlanForGroup(shortGroupId)}
            title={t.schedulePendingTitle}
            privacyText={t.draftStillPrivate}
          />
          <section style={{ padding: '18px 20px 0', maxWidth: 560 }}>
            <h1 className="h1 mobile-only">{t.schedulePendingTitle}</h1>
            <p style={{ margin: '8px 0 0', fontSize: 15, color: 'var(--text-muted)' }}>
              {t.schedulePendingDesc}
            </p>
            <div className="mobile-only" style={{ marginTop: 10 }}>
              <PrivacyNote text={t.draftStillPrivate} />
            </div>

            {error && (
              <div style={{ marginTop: 16 }}>
                <ErrorNotice message={error} />
              </div>
            )}

            <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <button
                type="button"
                className="btn-primary"
                onClick={() => void runAgentScheduling(draft, effectiveTrip)}
              >
                {t.generateScheduleBtn}
              </button>
              <button
                type="button"
                className="btn-outline"
                onClick={() => setManualReviewMode(true)}
              >
                {t.manualScheduleBtn}
              </button>
            </div>
          </section>
        </div>

        <ConflictDialog
          conflict={conflict}
          loadingLatest={loadingLatest}
          onUseLatest={() => void handleUseLatest()}
          onClose={() => setConflict(null)}
        />
      </AppShell>
    );
  }

  // ==================== SAVED STATE ====================
  if (draft.state === 'saved') {
    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-narrow" style={{ padding: '28px 20px' }}>
          <h1 className="h1">{t.savedPlanBannerTitle}</h1>
          <p style={{ margin: '10px 0 22px', color: 'var(--text-muted)' }}>
            {t.savedPlanReadOnlyNote}
          </p>
          <Link to={`/groups/${encodeURIComponent(draft.group_id)}`} className="btn-primary">
            {t.groupTitle(shortGroupId)}
          </Link>
        </div>
      </AppShell>
    );
  }

  // ==================== STEP 3: SCHEDULE REVIEW (M8 + D2 + Route Map) ====================
  const stops = draft.stops ?? [];
  const violations: Violation[] = draft.result?.violations ?? [];
  const violationCount = violations.length;
  const memberVnd = draft.result?.member_vnd ?? {};
  const totalVnd = draft.result?.total_vnd ?? 0;

  const stopsByDay = (() => {
    const map = new Map<string, { stop: Stop; index: number }[]>();
    if (trip?.dates) {
      for (const d of trip.dates) map.set(d, []);
    }
    stops.forEach((stop, index) => {
      const iso = extractIsoDate(stop.start);
      if (!map.has(iso)) map.set(iso, []);
      map.get(iso)!.push({ stop, index });
    });
    if (map.size === 0) {
      map.set(effectiveTrip.dates[0] || getVietnamTodayIso(), []);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  })();

  const safeActiveDay = Math.min(activeDayIndex, Math.max(0, stopsByDay.length - 1));
  const dateRangeStr = formatDateRange(stopsByDay.map(([d]) => d));
  const startPlaceObj = effectiveTrip.start_place_id
    ? catalogMap[effectiveTrip.start_place_id]
    : undefined;

  const stopViolationsMap = new Map<number, Violation[]>();
  const personalCapViolatedMembers = new Set<string>();
  let groupCapViolated = false;
  for (const v of violations) {
    if (v.stop_index >= 0) {
      const list = stopViolationsMap.get(v.stop_index) ?? [];
      list.push(v);
      stopViolationsMap.set(v.stop_index, list);
    }
    if (v.rule === 'personal_cap' && v.member_id) {
      personalCapViolatedMembers.add(v.member_id);
    }
    if (v.rule === 'group_cap') {
      groupCapViolated = true;
    }
  }

  // Build route map markers & coordinates for Schedule Review
  const { scheduleMarkers, scheduleRouteCoords } = (() => {
    const markers: MapMarkerItem[] = [];
    const coords: [number, number][] = [];
    if (startPlaceObj) {
      markers.push({
        id: `start-${startPlaceObj.id}`,
        lat: startPlaceObj.lat,
        lon: startPlaceObj.lon,
        label: 'S',
        title: t.departureAt(placeName(startPlaceObj.id)),
        subtitle: effectiveTrip.daily_start,
        tone: 'start',
      });
      coords.push([startPlaceObj.lon, startPlaceObj.lat]);
    }
    stops.forEach((s, idx) => {
      const p = catalogMap[s.place_id];
      if (!p) return;
      const hasViol = (stopViolationsMap.get(idx)?.length ?? 0) > 0;
      const isPinned = (draft.pinned ?? []).includes(s.place_id);
      markers.push({
        id: `stop-${idx}`,
        lat: p.lat,
        lon: p.lon,
        label: String(idx + 1),
        title: placeName(s.place_id),
        subtitle: `${extractHHMM(s.start)} – ${extractHHMM(s.end)}`,
        href: `/places/${encodeURIComponent(s.place_id)}`,
        tone: hasViol ? 'danger' : isPinned ? 'pinned' : 'active',
      });
      coords.push([p.lon, p.lat]);
    });
    return { scheduleMarkers: markers, scheduleRouteCoords: coords };
  })();

  const formatSelectionsSummary = (stop: Stop): string => {
    const detail = placeDetails[stop.place_id];
    const itemMap = new Map<string, MenuItem>();
    for (const mi of detail?.menu ?? []) itemMap.set(mi.item_id, mi);

    const byMember = new Map<string, string[]>();
    for (const sel of stop.selections) {
      const initial = sel.member_id.slice(0, 1).toUpperCase();
      const itemName = itemMap.get(sel.item_id)?.name ?? sel.item_id;
      const qtyStr = sel.quantity > 1 ? ` ×${sel.quantity}` : '';
      const arr = byMember.get(initial) ?? [];
      arr.push(`${itemName}${qtyStr}`);
      byMember.set(initial, arr);
    }
    return Array.from(byMember.entries())
      .map(([initial, items]) => `${initial}: ${items.join(', ')}`)
      .join(' · ');
  };

  const renderSpaceTicketMeta = (pid: string): string => {
    const p = catalogMap[pid] ?? placeDetails[pid]?.place;
    if (!p) return '';
    const hasTicket = p.ticket_price_vnd !== null && p.ticket_price_vnd > 0;
    if (p.indoor_outdoor === 'indoor') {
      return hasTicket ? t.indoorWithTicket : t.indoorFreeTicket;
    }
    if (p.indoor_outdoor === 'outdoor') {
      return hasTicket ? t.outdoorWithTicket : t.outdoorFreeTicket;
    }
    return hasTicket ? t.mixedWithTicket : t.mixedFreeTicket;
  };

  const memberOptions = group?.members.map((m) => m.member_id) ?? (me ? [me.id] : []);

  const renderStopTimeline = (dayIso: string, dayStops: { stop: Stop; index: number }[]) => (
    <div>
      <div className="timeline">
        {startPlaceObj && (
          <p style={{ position: 'relative', margin: 0, fontSize: 13, color: 'var(--text)' }}>
            <span className="timeline-dot" style={{ background: 'var(--text)', top: 3 }} />
            <b className="tabular">{effectiveTrip.daily_start}</b>{' '}
            {t.departureAt(placeName(startPlaceObj.id))}
          </p>
        )}

        {dayStops.length === 0 && (
          <p style={{ margin: '12px 0 4px', fontSize: 13, color: 'var(--text-muted)' }}>
            {t.noStopsYet}
          </p>
        )}

        {dayStops.map(({ stop, index }, idxInDay) => {
          const prevStop = idxInDay > 0 ? dayStops[idxInDay - 1].stop : null;
          const gapMin = prevStop ? diffMinutesRfc3339(prevStop.end, stop.start) : null;
          const stopViols = stopViolationsMap.get(index) ?? [];
          const hasViolation = stopViols.length > 0;
          const isPinned = (draft.pinned ?? []).includes(stop.place_id);
          const isEditingThis = editor?.stopIndex === index;
          const detailMenu = placeDetails[stop.place_id]?.menu ?? [];

          return (
            <div key={`${stop.place_id}-${index}`}>
              {gapMin !== null && gapMin >= 0 && (
                <p className="timeline-gap">
                  <IconRoute size={15} />
                  <span>{t.gapBetweenStops(gapMin)}</span>
                </p>
              )}
              {idxInDay === 0 && startPlaceObj && <div style={{ height: 14 }} />}

              {isEditingThis && editor ? (
                <article id={`stop-${index}`} className="timeline-stop timeline-stop-editing">
                  <span
                    className="timeline-dot"
                    style={{ background: hasViolation ? 'var(--danger-dot)' : 'var(--green)' }}
                  />
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span className="tabular" style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>
                      {editor.startHHMM} – {editor.endHHMM} · {t.stopLabel(index + 1)}
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn-text"
                        style={{ fontSize: 13, minHeight: 34, color: 'var(--text-muted)' }}
                        onClick={() => setEditor(null)}
                      >
                        {t.cancel}
                      </button>
                      <button
                        type="button"
                        className="btn-primary btn-primary-sm"
                        style={{ minHeight: 34, borderRadius: 9, padding: '0 14px', fontSize: 13 }}
                        disabled={savingSchedule}
                        onClick={() => void handleSaveStopEditor()}
                      >
                        {t.done}
                      </button>
                    </div>
                  </div>

                  <h3 style={{ margin: '4px 0 0', fontSize: 16, fontWeight: 700 }}>
                    {placeName(stop.place_id)}
                  </h3>

                  {stopsByDay.length > 1 && (
                    <label className="field" style={{ marginTop: 10, fontSize: 12 }}>
                      {t.dayLabel}
                      <select
                        value={editor.date}
                        onChange={(e) =>
                          setEditor((prev) => (prev ? { ...prev, date: e.target.value } : prev))
                        }
                        style={{ minHeight: 42, fontSize: 14 }}
                      >
                        {stopsByDay.map(([d]) => (
                          <option key={d} value={d}>
                            {formatDayHeading(d, locale)}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                    <label className="field" style={{ flex: 1, fontSize: 12 }}>
                      {t.startTimeLabel}
                      <input
                        type="time"
                        value={editor.startHHMM}
                        onChange={(e) =>
                          setEditor((prev) =>
                            prev ? { ...prev, startHHMM: e.target.value } : prev,
                          )
                        }
                        style={{ minHeight: 44 }}
                      />
                    </label>
                    <label className="field" style={{ flex: 1, fontSize: 12 }}>
                      {t.endTimeLabel}
                      <input
                        type="time"
                        value={editor.endHHMM}
                        onChange={(e) =>
                          setEditor((prev) =>
                            prev ? { ...prev, endHHMM: e.target.value } : prev,
                          )
                        }
                        style={{ minHeight: 44 }}
                      />
                    </label>
                  </div>

                  <p style={{ margin: '14px 0 8px', fontSize: 13, fontWeight: 600 }}>
                    {t.eachMemberOneItem}
                  </p>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {editor.selections.map((sel, selIdx) => (
                      <div
                        key={`${sel.member_id}-${selIdx}`}
                        style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}
                      >
                        <select
                          aria-label={t.memberCol}
                          value={sel.member_id}
                          onChange={(e) => {
                            const nextMember = e.target.value;
                            setEditor((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.selections];
                              next[selIdx] = { ...next[selIdx], member_id: nextMember };
                              return { ...prev, selections: next };
                            });
                          }}
                          style={{
                            minHeight: 44,
                            maxWidth: 112,
                            border: '1px solid var(--control-border)',
                            borderRadius: 10,
                            padding: '0 6px',
                            fontSize: 12,
                            fontWeight: 600,
                            background: '#FFFFFF',
                          }}
                        >
                          {memberOptions.map((mid) => (
                            <option key={mid} value={mid}>
                              {mid}
                            </option>
                          ))}
                        </select>

                        <select
                          className="stop-item-select"
                          aria-label={sel.member_id}
                          value={sel.item_id}
                          onChange={(e) => {
                            const nextId = e.target.value;
                            setEditor((prev) => {
                              if (!prev) return prev;
                              const next = [...prev.selections];
                              next[selIdx] = { ...next[selIdx], item_id: nextId };
                              return { ...prev, selections: next };
                            });
                          }}
                        >
                          {detailMenu.length === 0 ? (
                            <option value={sel.item_id}>{sel.item_id}</option>
                          ) : (
                            detailMenu.map((mi) => (
                              <option key={mi.item_id} value={mi.item_id}>
                                {mi.name}
                                {mi.price_vnd !== null
                                  ? ` · ${formatCurrency(mi.price_vnd, locale)}`
                                  : ''}
                              </option>
                            ))
                          )}
                        </select>

                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            border: '1px solid var(--control-border)',
                            borderRadius: 10,
                            minHeight: 44,
                            background: '#FFFFFF',
                          }}
                        >
                          <button
                            type="button"
                            aria-label={t.decreaseQty}
                            onClick={() =>
                              setEditor((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.selections];
                                if (next[selIdx].quantity <= 1) {
                                  const memberRows = next.filter(
                                    (x) => x.member_id === sel.member_id,
                                  ).length;
                                  if (memberRows > 1) {
                                    next.splice(selIdx, 1);
                                    return { ...prev, selections: next };
                                  }
                                  return prev;
                                }
                                next[selIdx] = {
                                  ...next[selIdx],
                                  quantity: next[selIdx].quantity - 1,
                                };
                                return { ...prev, selections: next };
                              })
                            }
                            style={{ width: 30, height: 42, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <IconMinus size={14} />
                          </button>
                          <span
                            className="tabular"
                            style={{ width: 18, textAlign: 'center', fontSize: 14, fontWeight: 600 }}
                          >
                            {sel.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label={t.increaseQty}
                            onClick={() =>
                              setEditor((prev) => {
                                if (!prev) return prev;
                                const next = [...prev.selections];
                                next[selIdx] = {
                                  ...next[selIdx],
                                  quantity: next[selIdx].quantity + 1,
                                };
                                return { ...prev, selections: next };
                              })
                            }
                            style={{ width: 30, height: 42, border: 0, background: 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                          >
                            <IconPlus size={14} />
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      marginTop: 10,
                      flexWrap: 'wrap',
                      gap: 8,
                    }}
                  >
                    {detailMenu.length > 0 && memberOptions.length > 0 && (
                      <button
                        type="button"
                        className="btn-text"
                        style={{ fontSize: 13, minHeight: 36 }}
                        onClick={() => {
                          const memberId =
                            memberOptions[editor.selections.length % memberOptions.length];
                          setEditor((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  selections: [
                                    ...prev.selections,
                                    {
                                      member_id: memberId,
                                      item_id: detailMenu[0].item_id,
                                      quantity: 1,
                                    },
                                  ],
                                }
                              : prev,
                          );
                        }}
                      >
                        {t.addMenuItem}
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-text"
                      style={{ fontSize: 13, minHeight: 36, color: 'var(--text-muted)' }}
                      disabled={savingSchedule}
                      onClick={() => void handleRemoveStop(index)}
                    >
                      <IconTrash size={14} />
                      {t.removeStopBtn}
                    </button>
                  </div>

                  <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                    {t.priceRecalcNote}
                  </p>
                </article>
              ) : (
                <article id={`stop-${index}`} className="timeline-stop">
                  <span
                    className="timeline-dot"
                    style={{
                      background: hasViolation ? 'var(--danger-dot)' : 'var(--green)',
                    }}
                  />
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 8,
                    }}
                  >
                    <span className="tabular" style={{ fontSize: 13, fontWeight: 600, color: 'var(--green)' }}>
                      {extractHHMM(stop.start)} – {extractHHMM(stop.end)} · {t.stopLabel(index + 1)}
                    </span>
                    <button
                      type="button"
                      className="btn-text"
                      style={{ fontSize: 13, minHeight: 34 }}
                      onClick={() => void openStopEditor(index)}
                    >
                      {t.edit}
                    </button>
                  </div>

                  <h3
                    style={{
                      margin: 0,
                      fontSize: 16,
                      fontWeight: 700,
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                    }}
                  >
                    <span>{placeName(stop.place_id)}</span>
                    {isPinned && (
                      <IconPin
                        size={14}
                        style={{ color: 'var(--ochre-icon)' }}
                        ariaLabel={t.pinnedLabel}
                      />
                    )}
                  </h3>

                  {stopViols.map((v, vi) => (
                    <p
                      key={vi}
                      style={{
                        margin: '6px 0 0',
                        display: 'flex',
                        gap: 6,
                        fontSize: 13,
                        lineHeight: 1.45,
                        color: 'var(--danger-text)',
                      }}
                    >
                      {v.rule === 'rain' ? (
                        <IconRain size={16} style={{ marginTop: 1 }} />
                      ) : (
                        <IconWarning size={16} style={{ marginTop: 1 }} />
                      )}
                      <span>{translateViolationMessage(v, locale)}</span>
                    </p>
                  ))}

                  {stop.selections.length > 0 && (
                    <p style={{ margin: '6px 0 0', fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>
                      {formatSelectionsSummary(stop)}
                    </p>
                  )}

                  <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
                    {renderSpaceTicketMeta(stop.place_id)}
                  </p>
                </article>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        className="btn-text"
        style={{ marginTop: 14, fontSize: 14, minHeight: 40 }}
        onClick={() => openAddPlaceSheet(dayIso)}
      >
        {t.addPlaceBtn}
      </button>
    </div>
  );

  const renderViolationsList = (isDesktop: boolean) => {
    if (violationCount === 0) return null;
    return (
      <section aria-labelledby={isDesktop ? 'iss-desktop' : 'iss-mobile'}>
        <h2
          id={isDesktop ? 'iss-desktop' : 'iss-mobile'}
          style={{ margin: 0, fontSize: 16, fontWeight: 700, color: 'var(--danger-text)' }}
        >
          {isDesktop ? t.issuesToFixDesktop(violationCount) : t.issuesToFixMobile(violationCount)}
        </h2>
        {violations.map((v, i) => {
          const isRain = v.rule === 'rain';
          const stopObj = v.stop_index >= 0 ? stops[v.stop_index] : undefined;
          const href = v.stop_index >= 0 ? `#stop-${v.stop_index}` : '#chi-phi';
          const msg = translateViolationMessage(v, locale);
          return (
            <a
              key={`${v.rule}-${v.stop_index}-${v.member_id ?? ''}-${i}`}
              href={href}
              onClick={() => {
                if (v.stop_index >= 0 && stopObj) {
                  const dayIso = extractIsoDate(stopObj.start);
                  const dIdx = stopsByDay.findIndex(([d]) => d === dayIso);
                  if (dIdx >= 0) setActiveDayIndex(dIdx);
                }
              }}
              className="list-row"
              style={{
                fontSize: 14,
                lineHeight: 1.45,
                alignItems: 'flex-start',
                padding: '10px 0',
                gap: 10,
              }}
            >
              {isRain ? (
                <IconRain size={18} style={{ color: 'var(--tile-blue)', marginTop: 1 }} />
              ) : (
                <IconWarning size={18} style={{ color: 'var(--danger-text)', marginTop: 1 }} />
              )}
              <span>
                {v.stop_index >= 0 && stopObj ? (
                  <>
                    <b style={{ fontWeight: 600 }}>
                      {t.stopLabel(v.stop_index + 1)} · {placeName(stopObj.place_id)}
                    </b>
                    {' — '}
                    {msg}
                  </>
                ) : (
                  msg
                )}
              </span>
            </a>
          );
        })}
      </section>
    );
  };

  const renderSpendingTable = (isDesktop: boolean) => {
    const members =
      group?.members ?? Object.keys(memberVnd).map((id) => ({ member_id: id, cap_vnd: null }));
    return (
      <section id={isDesktop ? undefined : 'chi-phi'} aria-labelledby={isDesktop ? 'sp-d' : 'sp-m'}>
        <h2 id={isDesktop ? 'sp-d' : 'sp-m'} className="h2">
          {isDesktop ? t.spendingTitleDesktop : t.spendingTitleMobile}
        </h2>
        <p style={{ margin: '6px 0 6px', fontSize: 13, color: 'var(--text-muted)' }}>
          {lowestPersonalCap !== null
            ? t.spendingNoteWithCap(formatCurrency(lowestPersonalCap, locale))
            : t.spendingNoteNoCap}
        </p>

        <table className="spending-table">
          <thead>
            <tr>
              <th scope="col" style={{ width: '40%' }}>
                {t.memberCol}
              </th>
              <th scope="col" style={{ width: '32%', textAlign: 'right' }}>
                {t.estCostCol}
              </th>
              <th scope="col" style={{ width: '28%', textAlign: 'right' }}>
                {t.maxBudgetCol}
              </th>
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const spent = memberVnd[m.member_id] ?? 0;
              const isOver = personalCapViolatedMembers.has(m.member_id);
              const overage =
                isOver && lowestPersonalCap !== null && spent > lowestPersonalCap
                  ? spent - lowestPersonalCap
                  : null;
              return (
                <tr key={m.member_id}>
                  <th
                    scope="row"
                    style={{
                      fontWeight: 500,
                      color: isOver ? 'var(--danger-text)' : 'var(--text)',
                    }}
                  >
                    {m.member_id}
                    {overage !== null && (
                      <div style={{ fontSize: 12, fontWeight: 600 }}>
                        {t.overBudgetBy(formatCurrency(overage, locale))}
                      </div>
                    )}
                  </th>
                  <td
                    className="tabular"
                    style={{
                      textAlign: 'right',
                      fontWeight: isOver ? 700 : 400,
                      color: isOver ? 'var(--danger-text)' : 'var(--text)',
                    }}
                  >
                    {formatCurrency(spent, locale)}
                  </td>
                  <td className="tabular" style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                    {lowestPersonalCap !== null
                      ? formatCurrency(lowestPersonalCap, locale)
                      : t.unlimited}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th
                scope="row"
                style={{
                  fontWeight: 700,
                  color: groupCapViolated ? 'var(--danger-text)' : 'var(--text)',
                }}
              >
                {t.wholeGroup}
              </th>
              <td
                className="tabular"
                style={{
                  textAlign: 'right',
                  fontWeight: 700,
                  color: groupCapViolated ? 'var(--danger-text)' : 'var(--text)',
                }}
              >
                {formatCurrency(totalVnd, locale)}
              </td>
              <td className="tabular" style={{ textAlign: 'right', color: 'var(--text-muted)' }}>
                {group ? formatCurrency(group.total_cap_vnd, locale) : '—'}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>
    );
  };

  const canSave =
    violationCount === 0 && stops.length > 0 && !editor && !savingPlan && !savingSchedule;

  const nonRemovedCandidates = (draft.candidates ?? []).filter(
    (id) => !(draft.removed ?? []).includes(id),
  );
  const addablePlaces = (() => {
    const q = addSearch.trim().toLowerCase();
    const candidateSet = new Set(nonRemovedCandidates);
    const removedSet = new Set(draft.removed ?? []);
    const all = catalogPlaces.filter((p) => !removedSet.has(p.id));
    const filtered = !q
      ? all
      : all.filter(
          (p) => p.name.toLowerCase().includes(q) || p.district.toLowerCase().includes(q),
        );
    return filtered.sort((a, b) => {
      const aCand = candidateSet.has(a.id) ? 0 : 1;
      const bCand = candidateSet.has(b.id) ? 0 : 1;
      if (aCand !== bCand) return aCand - bCand;
      return a.name.localeCompare(b.name, 'vi');
    });
  })();

  return (
    <AppShell activeTab="groups" showBottomTabs={false}>
      {/* ==================== MOBILE SCHEDULE (M8) ==================== */}
      <div className="mobile-only page-narrow has-bottom-bar">
        <StepHeader
          step={3}
          contextLabel={t.newPlanForGroup(shortGroupId)}
          backTo={`/groups/${encodeURIComponent(draft.group_id)}`}
        />

        <section style={{ padding: '14px 20px 0' }}>
          <h1 className="h1">{t.scheduleTitleMobile}</h1>
          <div style={{ marginTop: 8 }}>
            <PrivacyNote
              text={
                editor
                  ? t.draftPrivacyEditing(draft.version)
                  : t.draftPrivacySynced(draft.version)
              }
            />
          </div>
          {scheduleMarkers.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <button
                type="button"
                className={`chip chip-bold ${showRouteMap ? 'chip-active' : ''}`}
                onClick={() => setShowRouteMap((v) => !v)}
              >
                <IconMap size={16} />
                {showRouteMap ? t.hideRouteMap : t.showRouteMap}
              </button>
            </div>
          )}
        </section>

        {showRouteMap && scheduleMarkers.length > 0 && (
          <div style={{ padding: '14px 20px 0' }}>
            <OsmMap
              markers={scheduleMarkers}
              routeCoordinates={scheduleRouteCoords}
              height={280}
              style={{ borderRadius: 16 }}
              ariaLabel={t.showRouteMap}
            />
          </div>
        )}

        {draft.warning && (
          <div style={{ padding: '16px 20px 0' }}>
            <WarningBlock message={translateAgentWarning(draft.warning, locale)} />
          </div>
        )}

        {error && (
          <div style={{ padding: '14px 20px 0' }}>
            <ErrorNotice message={error} />
          </div>
        )}

        {violationCount > 0 && (
          <div style={{ padding: '20px 20px 0' }}>{renderViolationsList(false)}</div>
        )}

        {stopsByDay.length > 1 && (
          <div
            role="tablist"
            aria-label={t.visitDaysAria}
            style={{
              display: 'grid',
              gridTemplateColumns: `repeat(${Math.min(stopsByDay.length, 3)}, minmax(0, 1fr))`,
              gap: 4,
              margin: '20px 20px 0',
              padding: 4,
              borderRadius: 12,
              background: 'var(--bg-subtle)',
            }}
          >
            {stopsByDay.map(([dayIso, dayStops], idx) => {
              const selected = idx === safeActiveDay;
              return (
                <button
                  key={dayIso}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => {
                    setActiveDayIndex(idx);
                    setEditor(null);
                  }}
                  style={{
                    minHeight: 42,
                    border: 0,
                    borderRadius: 9,
                    background: selected ? '#FFFFFF' : 'transparent',
                    fontSize: 13,
                    fontWeight: selected ? 600 : 400,
                    color: selected ? 'var(--text)' : 'var(--text-muted)',
                    padding: '4px 6px',
                  }}
                >
                  {formatDayHeading(dayIso, locale)} · {t.dayStopsCount(dayStops.length)}
                </button>
              );
            })}
          </div>
        )}

        <div style={{ padding: '18px 20px 0' }}>
          {stopsByDay[safeActiveDay] &&
            renderStopTimeline(stopsByDay[safeActiveDay][0], stopsByDay[safeActiveDay][1])}
        </div>

        <div style={{ padding: '24px 20px 0' }}>{renderSpendingTable(false)}</div>

        <div className="bottom-action-bar">
          <div className="bottom-action-bar-inner">
            <button
              type="button"
              className="btn-primary"
              disabled={!canSave}
              aria-disabled={!canSave}
              onClick={() => void handleFinalSave()}
            >
              {savingPlan ? t.savingPlanBtn : t.saveAndShareBtn}
            </button>
            <p style={{ margin: '8px 0 0', textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
              {violationCount > 0 ? t.fixIssuesToSave(violationCount) : t.readyToSaveNote}
            </p>
          </div>
        </div>
      </div>

      {/* ==================== DESKTOP SCHEDULE (D2 + Route Map) ==================== */}
      <main className="desktop-only page-wide" style={{ padding: '28px 32px 48px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
          <div>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
              {t.groupTitle(shortGroupId)} · {dateRangeStr} · {effectiveTrip.daily_start}–
              {effectiveTrip.daily_end}
            </p>
            <h1 className="h1" style={{ marginTop: 6 }}>
              {t.scheduleTitleDesktop}
            </h1>
          </div>
          {scheduleMarkers.length > 0 && (
            <button
              type="button"
              className={`chip chip-bold ${showRouteMap ? 'chip-active' : ''}`}
              onClick={() => setShowRouteMap((v) => !v)}
            >
              <IconMap size={16} />
              {showRouteMap ? t.hideRouteMap : t.showRouteMap}
            </button>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: '6px 18px',
            alignItems: 'center',
            marginTop: 10,
            fontSize: 14,
          }}
        >
          <span style={{ color: 'var(--text-muted)' }}>{t.step1Label}</span>
          <span style={{ color: 'var(--text-muted)' }}>{t.step2Label}</span>
          <span aria-current="step" style={{ color: 'var(--green)', fontWeight: 700 }}>
            {t.step3Label}
          </span>
          <span style={{ flex: 1 }} />
          <PrivacyNote text={t.draftPrivacyDesktop(draft.version)} />
        </div>

        {showRouteMap && scheduleMarkers.length > 0 && (
          <div style={{ marginTop: 18 }}>
            <OsmMap
              markers={scheduleMarkers}
              routeCoordinates={scheduleRouteCoords}
              height={320}
              style={{ borderRadius: 16 }}
              ariaLabel={t.showRouteMap}
            />
          </div>
        )}

        {draft.warning && (
          <div style={{ marginTop: 18 }}>
            <WarningBlock message={translateAgentWarning(draft.warning, locale)} />
          </div>
        )}

        {error && (
          <div style={{ marginTop: 14 }}>
            <ErrorNotice message={error} />
          </div>
        )}

        <div className="schedule-desktop-layout">
          <section aria-label={t.visitDaysAria} className="schedule-days-grid">
            {stopsByDay.map(([dayIso, dayStops]) => (
              <div key={dayIso}>
                <h2 className="h2" style={{ marginBottom: 14 }}>
                  {formatDayHeading(dayIso, locale)}{' '}
                  <span style={{ fontWeight: 400, fontSize: 14, color: 'var(--text-muted)' }}>
                    · {t.dayStopsCount(dayStops.length)}
                  </span>
                </h2>
                {renderStopTimeline(dayIso, dayStops)}
              </div>
            ))}
          </section>

          <aside className="schedule-aside sticky-col" aria-label={t.spendingTitleDesktop}>
            {violationCount > 0 && (
              <div style={{ marginBottom: 28 }}>{renderViolationsList(true)}</div>
            )}

            {renderSpendingTable(true)}

            <div style={{ marginTop: 24 }}>
              <button
                type="button"
                className="btn-primary"
                disabled={!canSave}
                aria-disabled={!canSave}
                onClick={() => void handleFinalSave()}
              >
                {savingPlan ? t.savingPlanBtn : t.saveAndShareBtn}
              </button>
              <p style={{ margin: '8px 0 0', textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                {violationCount > 0 ? t.fixIssuesToSave(violationCount) : t.readyToSaveNote}
              </p>
            </div>
          </aside>
        </div>
      </main>

      {/* Add Place Sheet */}
      <SheetDialog
        open={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        titleId="add-stop-sheet-title"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 id="add-stop-sheet-title" className="font-display" style={{ margin: 0, fontSize: 20 }}>
            {t.addPlaceSheetTitle}
          </h2>
          <button
            type="button"
            className="btn-text"
            style={{ fontSize: 14 }}
            onClick={() => setAddSheetOpen(false)}
          >
            {t.close}
          </button>
        </div>

        <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
          <label className="field" style={{ flex: 1, fontSize: 13 }}>
            {t.startTimeLabel}
            <input type="time" value={addStartTime} onChange={(e) => setAddStartTime(e.target.value)} />
          </label>
          <label className="field" style={{ flex: 1, fontSize: 13 }}>
            {t.endTimeLabel}
            <input type="time" value={addEndTime} onChange={(e) => setAddEndTime(e.target.value)} />
          </label>
        </div>

        <div className="search-pill-wrap" style={{ marginTop: 12, maxWidth: 'none' }}>
          <IconSearch size={16} style={{ position: 'absolute', left: 12, color: 'var(--text-muted)' }} />
          <input
            type="search"
            value={addSearch}
            onChange={(e) => setAddSearch(e.target.value)}
            placeholder={t.searchPlacePlaceholder}
            aria-label={t.searchPlacePlaceholder}
          />
        </div>

        <div style={{ marginTop: 10, maxHeight: 260, overflowY: 'auto' }}>
          {addablePlaces.slice(0, 40).map((p) => {
            const active = p.id === addSelectedPlaceId;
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
                  padding: '10px 8px',
                  borderRadius: active ? 10 : 0,
                  textAlign: 'left',
                }}
                onClick={() => setAddSelectedPlaceId(p.id)}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontSize: 14, fontWeight: 600 }}>
                    {locale === 'en' && p.name_en ? p.name_en : p.name}
                  </span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)' }}>
                    {categoryLabel(p.category, p.category_vi, locale)} · {p.district} ·{' '}
                    {formatPlacePrice(p, locale)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div style={{ marginTop: 16 }}>
          <button
            type="button"
            className="btn-primary"
            disabled={!addSelectedPlaceId || addEndTime <= addStartTime || savingSchedule}
            onClick={() => void handleConfirmAddPlace()}
          >
            {t.addPlaceBtn}
          </button>
        </div>
      </SheetDialog>

      <ConflictDialog
        conflict={conflict}
        loadingLatest={loadingLatest}
        onUseLatest={() => void handleUseLatest()}
        onClose={() => setConflict(null)}
      />
    </AppShell>
  );
}
