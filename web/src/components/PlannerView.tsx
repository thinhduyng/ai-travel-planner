import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiError,
  confirmCandidates,
  generateAgentCandidates,
  generateAgentSchedule,
  getDraft,
  getGroup,
  getPlaceDetail,
  saveDraft,
  searchPlaces,
  updateDraftSchedule,
} from '../api';
import { formatVnd, rememberSavedPlan } from '../storage';
import type {
  Draft,
  Group,
  MenuItem,
  Place,
  Plan,
  Profile,
  Selection,
  Stop,
  TripRequest,
  Violation,
} from '../types';

const RULE_LABELS: Record<string, string> = {
  schema: 'Invalid schedule schema',
  place: 'Unknown or ineligible place',
  opening_hours: 'Outside opening hours (closed)',
  travel_data: 'Missing motorbike travel time',
  travel: 'Gap shorter than motorbike travel time',
  spending: 'Invalid spending/menu selection',
  price_data: 'Missing price data',
  member_selection: 'Missing menu item for member',
  admission: 'Missing paid admission ticket item',
  personal_cap: 'Exceeds lowest personal spending cap',
  group_cap: 'Exceeds group total cap',
  forecast: 'Missing 7-day weather forecast',
  rain: 'Outdoor stop above 60% rain chance',
  weather_data: 'Invalid weather setting data',
  pinned: 'Pinned place missing from schedule',
  removed: 'Removed place still in schedule',
};

function labelForRule(rule: string): string {
  return RULE_LABELS[rule] ? `${rule} — ${RULE_LABELS[rule]}` : rule;
}

function defaultStartDateICT(): string {
  const now = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const ict = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  return ict.toISOString().slice(0, 10);
}

function buildConsecutiveDates(startDate: string, days: number): string[] {
  const base = new Date(`${startDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return [];
  const out: string[] = [];
  for (let i = 0; i < days; i++) {
    const d = new Date(base.getTime() + i * 24 * 60 * 60 * 1000);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

function formatDayHeading(dateStr: string, index: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return `day ${index + 1} — ${dateStr}`;
  const weekday = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getUTCDay()];
  return `day ${index + 1} — ${dateStr} (${weekday})`;
}

function toVietnamParts(iso: string): { date: string; time: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return { date: defaultStartDateICT(), time: '09:00' };
  }
  const ict = new Date(parsed.getTime() + 7 * 60 * 60 * 1000);
  return {
    date: ict.toISOString().slice(0, 10),
    time: ict.toISOString().slice(11, 16),
  };
}

function fromVietnamParts(date: string, time: string): string {
  return `${date}T${time}:00+07:00`;
}

function summarizeHours(p: Place | undefined): string {
  if (!p?.opening_hours) return '—';
  const mon = p.opening_hours.mon ?? [];
  const sun = p.opening_hours.sun ?? [];
  const fmt = (list: [string, string][]) =>
    list.length === 0 ? 'closed' : list.map(([o, c]) => `${o}-${c}`).join(', ');
  return `Mon ${fmt(mon)} · Sun ${fmt(sun)}`;
}

interface EditableStop {
  place_id: string;
  date: string;
  start: string;
  end: string;
  selections: Selection[];
}

function stopsToEditable(stops: Stop[] | null): EditableStop[] {
  return (stops ?? []).map((s) => {
    const startP = toVietnamParts(s.start);
    const endP = toVietnamParts(s.end);
    return {
      place_id: s.place_id,
      date: startP.date,
      start: startP.time,
      end: endP.time,
      selections: s.selections.map((sel) => ({ ...sel })),
    };
  });
}

function editableToStops(rows: EditableStop[]): Stop[] {
  return rows.map((r) => ({
    place_id: r.place_id,
    start: fromVietnamParts(r.date, r.start),
    end: fromVietnamParts(r.date, r.end),
    selections: r.selections.map((sel) => ({
      member_id: sel.member_id,
      item_id: sel.item_id,
      quantity: Math.max(1, Math.trunc(Number(sel.quantity) || 1)),
    })),
  }));
}

interface PlannerViewProps {
  groupId: string;
  profile: Profile | null;
  onNavigate: (path: string) => void;
  onUnauthorized: () => void;
}

export function PlannerView({
  groupId,
  profile,
  onNavigate,
  onUnauthorized,
}: PlannerViewProps) {
  const [group, setGroup] = useState<Group | null>(null);
  const [places, setPlaces] = useState<Place[]>([]);
  const [menus, setMenus] = useState<Record<string, MenuItem[]>>({});

  const [startDate, setStartDate] = useState(() => defaultStartDateICT());
  const [numDays, setNumDays] = useState(1);
  const [dailyStart, setDailyStart] = useState('08:30');
  const [dailyEnd, setDailyEnd] = useState('20:30');
  const [startPlaceId, setStartPlaceId] = useState('p001');
  const [resumeDraftId, setResumeDraftId] = useState('');

  const [draft, setDraft] = useState<Draft | null>(null);
  const [activeTrip, setActiveTrip] = useState<TripRequest | null>(null);
  const [pinnedSet, setPinnedSet] = useState<Record<string, boolean>>({});
  const [removedSet, setRemovedSet] = useState<Record<string, boolean>>({});

  const [editStops, setEditStops] = useState<EditableStop[]>([]);
  const [dirty, setDirty] = useState(false);
  const [savedPlan, setSavedPlan] = useState<Plan | null>(null);
  const [saveViolations, setSaveViolations] = useState<Violation[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const placeById = useMemo(() => {
    const map: Record<string, Place> = {};
    for (const p of places) map[p.id] = p;
    return map;
  }, [places]);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    Promise.all([getGroup(groupId), searchPlaces({})])
      .then(([g, pRes]) => {
        if (!active) return;
        setGroup(g);
        setPlaces(pRes.places);
        if (pRes.places.length > 0 && !pRes.places.some((p) => p.id === startPlaceId)) {
          setStartPlaceId(pRes.places[0].id);
        }
      })
      .catch((err) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          onUnauthorized();
          return;
        }
        setError(
          err instanceof ApiError
            ? `${err.message} (${err.status})`
            : 'Could not load group or catalog.',
        );
      });
    return () => {
      active = false;
    };
  }, [groupId, profile?.id]);

  useEffect(() => {
    const missing = Array.from(new Set(editStops.map((s) => s.place_id))).filter(
      (id) => id && !menus[id],
    );
    if (missing.length === 0) return;
    let active = true;
    Promise.all(
      missing.map((id) =>
        getPlaceDetail(id)
          .then((res) => [id, res.menu] as const)
          .catch(() => [id, [] as MenuItem[]] as const),
      ),
    ).then((entries) => {
      if (!active) return;
      setMenus((prev) => {
        const next = { ...prev };
        for (const [id, list] of entries) next[id] = list;
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [editStops, menus]);

  function syncDraft(nextDraft: Draft) {
    setDraft(nextDraft);
    setEditStops(stopsToEditable(nextDraft.stops));
    setDirty(false);
    setSaveViolations([]);
    const pMap: Record<string, boolean> = {};
    for (const id of nextDraft.pinned) pMap[id] = true;
    setPinnedSet(pMap);
    const rMap: Record<string, boolean> = {};
    for (const id of nextDraft.removed) rMap[id] = true;
    setRemovedSet(rMap);
  }

  function currentTrip(): TripRequest {
    return (
      activeTrip ?? {
        dates: buildConsecutiveDates(startDate, numDays),
        daily_start: dailyStart,
        daily_end: dailyEnd,
        start_place_id: startPlaceId,
      }
    );
  }

  if (!profile) {
    return (
      <section className="sheet">
        <p className="section-label">itinerary planner</p>
        <h1>Sign in Required</h1>
        <p className="muted">Sign in to generate and review private trip drafts for this group.</p>
        <button type="button" className="btn-primary" onClick={() => onNavigate('/login')}>
          Sign in
        </button>
      </section>
    );
  }

  async function handleProposeCandidates(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setSavedPlan(null);
    const trip: TripRequest = {
      dates: buildConsecutiveDates(startDate, numDays),
      daily_start: dailyStart,
      daily_end: dailyEnd,
      start_place_id: startPlaceId,
    };
    if (trip.dates.length === 0) {
      setError('Pick a valid start date.');
      return;
    }
    setBusy(true);
    try {
      const created = await generateAgentCandidates(groupId, trip);
      setActiveTrip(trip);
      syncDraft(created);
      setStatus('Step 1 ready: pin or remove places in the table below, then confirm.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(
        err instanceof ApiError ? `${err.message} (${err.status})` : 'Candidate proposal failed.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleResumeDraft(e: FormEvent) {
    e.preventDefault();
    if (!resumeDraftId.trim()) return;
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const loaded = await getDraft(resumeDraftId.trim());
      syncDraft(loaded);
      setStatus(`Loaded private draft ${loaded.id} (${loaded.state}, v${loaded.version}).`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? `${err.message} (${err.status})` : 'Could not load draft.');
    } finally {
      setBusy(false);
    }
  }

  function togglePin(id: string) {
    setPinnedSet((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (next[id]) setRemovedSet((r) => ({ ...r, [id]: false }));
      return next;
    });
  }

  function toggleRemove(id: string) {
    setRemovedSet((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      if (next[id]) setPinnedSet((p) => ({ ...p, [id]: false }));
      return next;
    });
  }

  async function handleConfirmAndSchedule() {
    if (!draft) return;
    setError(null);
    setStatus(null);
    setBusy(true);
    const trip = currentTrip();
    try {
      let current = draft;
      if (current.state === 'candidates_pending') {
        const pinned = current.candidates.filter((id) => pinnedSet[id]);
        const removed = current.candidates.filter((id) => removedSet[id]);
        current = await confirmCandidates(current.id, current.version, pinned, removed);
        syncDraft(current);
      }
      const reviewed = await generateAgentSchedule(current.id, current.version, trip);
      syncDraft(reviewed);
      setStatus('Step 2 ready: review the timetable and spending below, edit if needed, then press Save.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        const fresh = await getDraft(draft.id).catch(() => null);
        if (fresh) syncDraft(fresh);
        setError('Draft version changed (409). Refetched the latest draft — please review and retry.');
      } else {
        setError(
          err instanceof ApiError ? `${err.message} (${err.status})` : 'Schedule generation failed.',
        );
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleApplyEdits() {
    if (!draft) return;
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const updated = await updateDraftSchedule(draft.id, draft.version, editableToStops(editStops));
      syncDraft(updated);
      setStatus(`Draft updated (v${updated.version}) and re-validated in backend. Still private.`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      if (err instanceof ApiError && err.status === 409) {
        const fresh = await getDraft(draft.id).catch(() => null);
        if (fresh) syncDraft(fresh);
        setError('Draft version changed (409). Refetched the latest version.');
      } else {
        setError(err instanceof ApiError ? `${err.message} (${err.status})` : 'Could not update draft.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveToGroup() {
    if (!draft) return;
    setError(null);
    setStatus(null);
    setSaveViolations([]);
    setBusy(true);
    try {
      const plan = await saveDraft(draft.id, draft.version);
      rememberSavedPlan(plan.group_id, plan.id);
      setSavedPlan(plan);
      setDraft((prev) => (prev ? { ...prev, state: 'saved' } : prev));
      setStatus(`Saved and shared with group. Plan ID: ${plan.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      if (err instanceof ApiError && err.status === 422) {
        setSaveViolations(err.details);
        setError('Save refused (422): schedule violates backend rules. Nothing was shared.');
      } else if (err instanceof ApiError && err.status === 409) {
        const fresh = await getDraft(draft.id).catch(() => null);
        if (fresh) syncDraft(fresh);
        setError('Draft version changed (409). Refetched the latest draft.');
      } else {
        setError(err instanceof ApiError ? `${err.message} (${err.status})` : 'Save failed.');
      }
    } finally {
      setBusy(false);
    }
  }

  function updateStopField(idx: number, patch: Partial<EditableStop>) {
    setEditStops((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
    setDirty(true);
  }

  function updateSelectionField(stopIdx: number, selIdx: number, patch: Partial<Selection>) {
    setEditStops((prev) =>
      prev.map((s, i) =>
        i === stopIdx
          ? {
              ...s,
              selections: s.selections.map((sel, j) => (j === selIdx ? { ...sel, ...patch } : sel)),
            }
          : s,
      ),
    );
    setDirty(true);
  }

  function addSelection(stopIdx: number) {
    const stop = editStops[stopIdx];
    const firstItem = menus[stop.place_id]?.[0]?.item_id ?? '';
    const firstMember = group?.members[0]?.member_id ?? profile?.id ?? '';
    setEditStops((prev) =>
      prev.map((s, i) =>
        i === stopIdx
          ? {
              ...s,
              selections: [...s.selections, { member_id: firstMember, item_id: firstItem, quantity: 1 }],
            }
          : s,
      ),
    );
    setDirty(true);
  }

  function removeSelection(stopIdx: number, selIdx: number) {
    setEditStops((prev) =>
      prev.map((s, i) =>
        i === stopIdx ? { ...s, selections: s.selections.filter((_, j) => j !== selIdx) } : s,
      ),
    );
    setDirty(true);
  }

  function addStop() {
    const firstPlace = draft?.candidates.find((id) => !removedSet[id]) ?? places[0]?.id ?? 'p001';
    const firstItem = menus[firstPlace]?.[0]?.item_id ?? '';
    const members = group?.members ?? [{ member_id: profile?.id ?? '', cap_vnd: null }];
    setEditStops((prev) => [
      ...prev,
      {
        place_id: firstPlace,
        date: startDate,
        start: '14:00',
        end: '15:00',
        selections: members.map((m) => ({ member_id: m.member_id, item_id: firstItem, quantity: 1 })),
      },
    ]);
    setDirty(true);
  }

  function removeStop(idx: number) {
    setEditStops((prev) => prev.filter((_, i) => i !== idx));
    setDirty(true);
  }

  const lowestCap = group
    ? group.members.reduce<number | null>(
        (acc, m) => (m.cap_vnd === null ? acc : acc === null ? m.cap_vnd : Math.min(acc, m.cap_vnd)),
        null,
      )
    : null;
  const draftViolations = draft?.result?.violations ?? [];
  const memberCosts = draft?.result?.member_vnd ?? {};

  // Group stop indices by date so the review schedule renders as a ruled day-by-day timetable.
  const stopGroupsByDate = useMemo(() => {
    const order: string[] = [];
    const map: Record<string, number[]> = {};
    editStops.forEach((s, idx) => {
      if (!map[s.date]) {
        map[s.date] = [];
        order.push(s.date);
      }
      map[s.date].push(idx);
    });
    order.sort();
    return order.map((date) => ({ date, indices: map[date] }));
  }, [editStops]);

  return (
    <div>
      <p className="no-print" style={{ marginTop: 0 }}>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onNavigate(`/groups/${groupId}`)}
        >
          Back to Group {groupId}
        </button>
      </p>

      <p className="section-label">itinerary planner · two confirmations</p>
      <h1>
        Group <span className="mono">{groupId}</span>
      </h1>

      {draft?.warning && (
        <div className="alert-red" role="alert">
          <strong>Agent Limit Reached:</strong> {draft.warning}
        </div>
      )}

      {error && (
        <div className="alert-red" role="alert">
          {error}
        </div>
      )}

      {saveViolations.length > 0 && (
        <div className="alert-red" role="alert">
          <strong>Save Refused by Backend Validator:</strong>
          <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
            {saveViolations.map((v, idx) => (
              <li key={idx}>
                <strong className="mono">{v.rule}</strong> — {labelForRule(v.rule)}
                {v.stop_index >= 0 ? ` (stop ${v.stop_index + 1})` : ' (plan-wide)'}
                {v.member_id ? ` · member ${v.member_id}` : ''}
              </li>
            ))}
          </ul>
        </div>
      )}

      {status && (
        <div className="alert-ok" role="status">
          {status}
        </div>
      )}

      {savedPlan && (
        <div className="alert-ok">
          <strong>Published to Group:</strong> Plan <span className="mono">{savedPlan.id}</span> ·{' '}
          <a
            href={`/groups/${savedPlan.group_id}/plans/${savedPlan.id}`}
            onClick={(e) => {
              e.preventDefault();
              onNavigate(`/groups/${savedPlan.group_id}/plans/${savedPlan.id}`);
            }}
          >
            Open Printable Shared Timetable
          </a>
        </div>
      )}

      <section className="sheet no-print">
        <h3>Trip Parameters</h3>
        <form onSubmit={handleProposeCandidates} className="row">
          <div className="field">
            <label htmlFor="trip-date">Start date</label>
            <input
              id="trip-date"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              required
            />
          </div>
          <div className="field" style={{ minWidth: 74 }}>
            <label htmlFor="trip-days">Days</label>
            <select
              id="trip-days"
              value={numDays}
              onChange={(e) => setNumDays(Number(e.target.value))}
            >
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </select>
          </div>
          <div className="field" style={{ minWidth: 100 }}>
            <label htmlFor="trip-from">Start (ICT)</label>
            <input
              id="trip-from"
              type="time"
              value={dailyStart}
              onChange={(e) => setDailyStart(e.target.value)}
              required
            />
          </div>
          <div className="field" style={{ minWidth: 100 }}>
            <label htmlFor="trip-to">End (ICT)</label>
            <input
              id="trip-to"
              type="time"
              value={dailyEnd}
              onChange={(e) => setDailyEnd(e.target.value)}
              required
            />
          </div>
          <div className="field" style={{ flex: 1, minWidth: 220 }}>
            <label htmlFor="trip-start-place">Starting point</label>
            <select
              id="trip-start-place"
              value={startPlaceId}
              onChange={(e) => setStartPlaceId(e.target.value)}
            >
              {places.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id} — {p.name} ({p.district})
                </option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Running agent...' : '1. Propose Candidates'}
          </button>
        </form>

        <form onSubmit={handleResumeDraft} className="row" style={{ marginTop: 10 }}>
          <div className="field" style={{ flex: 1, maxWidth: 420 }}>
            <label htmlFor="resume-draft-id">Resume private draft by ID</label>
            <input
              id="resume-draft-id"
              value={resumeDraftId}
              onChange={(e) => setResumeDraftId(e.target.value)}
              placeholder="Paste owner draft ID"
            />
          </div>
          <button type="submit" className="btn-secondary" disabled={busy}>
            Load draft
          </button>
        </form>
      </section>

      {draft && (draft.state === 'candidates_pending' || draft.state === 'schedule_pending') && (
        <section className="sheet">
          <div className="row-between">
            <div>
              <p className="section-label">
                confirmation 1 · private draft ({draft.id} · v{draft.version})
              </p>
              <h2>Proposed Places ({draft.candidates.length})</h2>
              <p className="muted" style={{ marginTop: 0 }}>
                Pin places that must be included or remove places to exclude. Nothing proceeds until
                you confirm.
              </p>
            </div>
            <button
              type="button"
              className="btn-primary"
              onClick={handleConfirmAndSchedule}
              disabled={busy}
            >
              {busy
                ? 'Building schedule...'
                : draft.state === 'schedule_pending'
                  ? 'Generate Schedule'
                  : 'Confirm & Build Schedule'}
            </button>
          </div>

          <table style={{ marginTop: 10 }}>
            <thead>
              <tr>
                <th>ID</th>
                <th>Place &amp; Address</th>
                <th>Type / Setting</th>
                <th>Hours</th>
                <th className="num">Ticket</th>
                <th className="no-print">Decision</th>
              </tr>
            </thead>
            <tbody>
              {draft.candidates.map((id) => {
                const p = placeById[id];
                const isPinned = Boolean(pinnedSet[id]);
                const isRemoved = Boolean(removedSet[id]);
                return (
                  <tr
                    key={id}
                    className={isPinned ? 'row-pinned' : isRemoved ? 'row-removed' : undefined}
                  >
                    <td className="mono muted">{id}</td>
                    <td>
                      <strong>{p ? p.name : id}</strong>
                      {isPinned && (
                        <span className="meta-tag-strong" style={{ marginLeft: 8 }}>
                          [PINNED]
                        </span>
                      )}
                      {isRemoved && (
                        <span className="meta-tag-danger" style={{ marginLeft: 8 }}>
                          [REMOVED]
                        </span>
                      )}
                      {p && (
                        <div className="muted">
                          {p.address} · {p.district}
                        </div>
                      )}
                    </td>
                    <td className="mono muted">
                      {p ? `${p.category} · ${p.indoor_outdoor}` : '—'}
                    </td>
                    <td className="mono muted">{summarizeHours(p)}</td>
                    <td className="num">
                      {!p || p.ticket_price_vnd === null
                        ? '—'
                        : p.ticket_price_vnd === 0
                          ? 'Free'
                          : formatVnd(p.ticket_price_vnd)}
                    </td>
                    <td className="actions-cell no-print" style={{ whiteSpace: 'nowrap' }}>
                      <button
                        type="button"
                        className={isPinned ? 'btn-pin-active' : 'btn-secondary'}
                        style={{ marginRight: 6 }}
                        onClick={() => togglePin(id)}
                        disabled={draft.state !== 'candidates_pending' || busy}
                      >
                        {isPinned ? 'Pinned' : 'Pin'}
                      </button>
                      <button
                        type="button"
                        className={isRemoved ? 'btn-remove-active' : 'btn-secondary'}
                        onClick={() => toggleRemove(id)}
                        disabled={draft.state !== 'candidates_pending' || busy}
                      >
                        {isRemoved ? 'Removed' : 'Remove'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {draft && (draft.state === 'review' || draft.state === 'saved') && (
        <section className="sheet">
          <div className="row-between">
            <div>
              <p className="section-label">
                confirmation 2 · {draft.state === 'saved' ? 'published to group' : 'private review draft'}{' '}
                ({draft.id} · v{draft.version})
              </p>
              <h2>Schedule Timetable &amp; Spending</h2>
              <p className="muted" style={{ marginTop: 0 }}>
                Pinned: <span className="mono">{draft.pinned.length ? draft.pinned.join(', ') : 'none'}</span> ·
                Removed: <span className="mono">{draft.removed.length ? draft.removed.join(', ') : 'none'}</span>
              </p>
            </div>
            <div className="row no-print">
              <button
                type="button"
                className="btn-secondary"
                onClick={handleApplyEdits}
                disabled={busy || draft.state === 'saved'}
              >
                {busy ? 'Validating...' : 'Apply Edits & Re-validate'}
              </button>
              <button
                type="button"
                className="btn-primary"
                onClick={handleSaveToGroup}
                disabled={busy || dirty}
                title={dirty ? 'Apply edits first before saving' : 'Validate in backend and share with group'}
              >
                {busy ? 'Saving...' : 'Save & Share with Group'}
              </button>
            </div>
          </div>

          {dirty && (
            <div className="alert-warn" style={{ marginTop: 10 }}>
              Unapplied edits in timetable. Click <strong>Apply Edits &amp; Re-validate</strong>{' '}
              before pressing Save.
            </div>
          )}

          {draftViolations.length > 0 && (
            <div className="alert-red" style={{ marginTop: 10 }} role="alert">
              <strong>Backend Validation Violations ({draftViolations.length}):</strong>
              <ul style={{ margin: '4px 0 0', paddingLeft: 18 }}>
                {draftViolations.map((v, idx) => (
                  <li key={idx}>
                    <strong className="mono">{v.rule}</strong> — {labelForRule(v.rule)}
                    {v.stop_index >= 0 ? ` (stop ${v.stop_index + 1})` : ' (plan-wide)'}
                    {v.member_id ? ` · member ${v.member_id}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div style={{ maxWidth: 560, marginTop: 12 }}>
            <h3>Spending Summary (Backend Computed)</h3>
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th className="num">Computed Spend</th>
                  <th className="num">Effective Cap (Lowest)</th>
                </tr>
              </thead>
              <tbody>
                {(group?.members ?? []).map((m) => {
                  const spend = memberCosts[m.member_id] ?? 0;
                  const over = lowestCap !== null && spend > lowestCap;
                  return (
                    <tr key={m.member_id}>
                      <td className="mono">{m.member_id}</td>
                      <td
                        className="num"
                        style={{ color: over ? 'var(--danger)' : undefined, fontWeight: over ? 700 : 400 }}
                      >
                        {formatVnd(spend)}
                      </td>
                      <td className="num muted">
                        {lowestCap === null ? 'No personal cap' : formatVnd(lowestCap)}
                      </td>
                    </tr>
                  );
                })}
                <tr>
                  <td>
                    <strong>Group Total</strong>
                  </td>
                  <td
                    className="num"
                    style={{
                      color:
                        group && (draft.result?.total_vnd ?? 0) > group.total_cap_vnd
                          ? 'var(--danger)'
                          : undefined,
                      fontWeight: 700,
                    }}
                  >
                    {formatVnd(draft.result?.total_vnd ?? 0)}
                  </td>
                  <td className="num muted">
                    {group ? formatVnd(group.total_cap_vnd) : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="row-between" style={{ marginTop: 20 }}>
            <h3 style={{ margin: 0 }}>Itinerary Timetable ({editStops.length} stops)</h3>
            {draft.state !== 'saved' && (
              <button type="button" className="btn-secondary no-print" onClick={addStop} disabled={busy}>
                Add Stop
              </button>
            )}
          </div>

          {stopGroupsByDate.map((dayGroup, dayIdx) => (
            <div key={dayGroup.date}>
              <hr className="day-rule" />
              <p className="day-label">{formatDayHeading(dayGroup.date, dayIdx)}</p>
              <table>
                <thead>
                  <tr>
                    <th className="timetable-time">Time (ICT)</th>
                    <th className="timetable-place">Place &amp; Address</th>
                    <th>Menu Selections &amp; Notes</th>
                    {draft.state !== 'saved' && <th className="no-print" style={{ width: 80 }}>Row</th>}
                  </tr>
                </thead>
                <tbody>
                  {dayGroup.indices.map((stopIdx) => {
                    const stop = editStops[stopIdx];
                    const pl = placeById[stop.place_id];
                    const stopMenu = menus[stop.place_id] ?? [];
                    return (
                      <tr key={stopIdx}>
                        <td className="timetable-time">
                          {draft.state === 'saved' ? (
                            <span>
                              {stop.start}–{stop.end}
                            </span>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                              <input
                                aria-label={`Stop ${stopIdx + 1} date`}
                                type="date"
                                value={stop.date}
                                onChange={(e) => updateStopField(stopIdx, { date: e.target.value })}
                                style={{ width: 126 }}
                              />
                              <div style={{ display: 'flex', gap: 4 }}>
                                <input
                                  aria-label={`Stop ${stopIdx + 1} start`}
                                  type="time"
                                  value={stop.start}
                                  onChange={(e) => updateStopField(stopIdx, { start: e.target.value })}
                                  style={{ width: 61, padding: '4px 3px' }}
                                />
                                <input
                                  aria-label={`Stop ${stopIdx + 1} end`}
                                  type="time"
                                  value={stop.end}
                                  onChange={(e) => updateStopField(stopIdx, { end: e.target.value })}
                                  style={{ width: 61, padding: '4px 3px' }}
                                />
                              </div>
                            </div>
                          )}
                        </td>
                        <td className="timetable-place">
                          {draft.state === 'saved' ? (
                            <div>
                              <strong>{pl ? pl.name : stop.place_id}</strong>{' '}
                              <span className="mono muted">({stop.place_id})</span>
                            </div>
                          ) : (
                            <select
                              aria-label={`Stop ${stopIdx + 1} place`}
                              value={stop.place_id}
                              style={{ width: '100%' }}
                              onChange={(e) => updateStopField(stopIdx, { place_id: e.target.value })}
                            >
                              {places.map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.id} — {p.name} ({p.indoor_outdoor})
                                </option>
                              ))}
                            </select>
                          )}
                          {pl && (
                            <div className="muted" style={{ marginTop: 4 }}>
                              {pl.address} · {pl.district} · {pl.indoor_outdoor}
                            </div>
                          )}
                        </td>
                        <td>
                          {stop.selections.map((sel, selIdx) => {
                            const menuItem = stopMenu.find((m) => m.item_id === sel.item_id);
                            return draft.state === 'saved' ? (
                              <div key={selIdx} className="mono">
                                {sel.member_id}: {menuItem ? menuItem.name : sel.item_id} x{' '}
                                {sel.quantity}
                                {menuItem && menuItem.price_vnd !== null
                                  ? ` (${formatVnd(menuItem.price_vnd * sel.quantity)})`
                                  : ''}
                              </div>
                            ) : (
                              <div
                                key={selIdx}
                                className="row"
                                style={{ gap: 6, marginBottom: 4, alignItems: 'center' }}
                              >
                                <select
                                  aria-label="Member"
                                  value={sel.member_id}
                                  onChange={(e) =>
                                    updateSelectionField(stopIdx, selIdx, {
                                      member_id: e.target.value,
                                    })
                                  }
                                >
                                  {(group?.members ?? []).map((m) => (
                                    <option key={m.member_id} value={m.member_id}>
                                      {m.member_id}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  aria-label="Menu item"
                                  value={sel.item_id}
                                  style={{ flex: 1, minWidth: 160 }}
                                  onChange={(e) =>
                                    updateSelectionField(stopIdx, selIdx, {
                                      item_id: e.target.value,
                                    })
                                  }
                                >
                                  {stopMenu.length === 0 ? (
                                    <option value={sel.item_id}>
                                      {sel.item_id || 'Loading menu...'}
                                    </option>
                                  ) : (
                                    stopMenu.map((it) => (
                                      <option key={it.item_id} value={it.item_id}>
                                        {it.name} ({it.kind}) — {formatVnd(it.price_vnd ?? 0)}
                                      </option>
                                    ))
                                  )}
                                </select>
                                <input
                                  aria-label="Quantity"
                                  type="number"
                                  min={1}
                                  max={20}
                                  style={{ width: 58 }}
                                  value={sel.quantity}
                                  onChange={(e) =>
                                    updateSelectionField(stopIdx, selIdx, {
                                      quantity: Number(e.target.value),
                                    })
                                  }
                                />
                                <button
                                  type="button"
                                  className="btn-secondary"
                                  onClick={() => removeSelection(stopIdx, selIdx)}
                                >
                                  Remove
                                </button>
                              </div>
                            );
                          })}
                          {draft.state !== 'saved' && (
                            <button
                              type="button"
                              className="btn-secondary no-print"
                              style={{ marginTop: 4, fontSize: '0.82rem', padding: '3px 8px' }}
                              onClick={() => addSelection(stopIdx)}
                            >
                              Add item
                            </button>
                          )}
                        </td>
                        {draft.state !== 'saved' && (
                          <td className="no-print">
                            <button
                              type="button"
                              className="btn-danger"
                              onClick={() => removeStop(stopIdx)}
                              disabled={busy}
                            >
                              Delete
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
