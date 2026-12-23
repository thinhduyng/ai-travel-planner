import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, getGroup, getSavedPlan, updateSavedPlan } from '../api';
import { ConflictDialog, type ConflictInfo } from '../components/ConflictDialog';
import { IconCheck, IconCheckCircle, IconChevronLeft, IconCopy } from '../components/Icons';
import { AppShell, ErrorNotice, PrivacyNote } from '../components/Layout';
import { OsmMap, type MapMarkerItem } from '../components/OsmMap';
import { SignInForm } from '../components/SignInForm';
import { useApp } from '../context';
import {
  categoryLabel,
  extractHHMM,
  extractIsoDate,
  formatDateRange,
  formatDayHeading,
  translateViolationMessage,
  useI18n,
} from '../i18n';
import { Link } from '../router';
import {
  formatCurrency,
  formatShortGroupId,
  rememberGroup,
  rememberSavedPlan,
} from '../storage';
import type { Group, Plan, Stop } from '../types';

export function SavedPlanScreen({
  groupId,
  planId,
}: {
  groupId: string;
  planId: string;
}) {
  const { me, authLoading, catalogMap, placeDetails, getPlaceDetailCached, handleUnauthorized } =
    useApp();
  const { t, locale } = useI18n();

  const [plan, setPlan] = useState<Plan | null>(null);
  const [group, setGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftStops, setDraftStops] = useState<Stop[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [violations, setViolations] = useState<NonNullable<Plan['result']['violations']>>([]);
  const [conflict, setConflict] = useState<ConflictInfo | null>(null);

  const load = useCallback(async () => {
    if (!me) return;
    setLoading(true);
    setError(null);
    try {
      const [p, g] = await Promise.all([
        getSavedPlan(groupId, planId),
        getGroup(groupId).catch(() => null),
      ]);
      setPlan(p);
      setDraftStops(p.stops.map((stop) => ({ ...stop, selections: stop.selections.map((selection) => ({ ...selection })) })));
      setGroup(g);
      rememberGroup(groupId);
      const dates = Array.from(new Set(p.stops.map((s) => extractIsoDate(s.start)))).sort();
      const summary = `${formatDateRange(dates)} · ${t.daysCount(Math.max(1, dates.length))} · ${t.dayStopsCount(p.stops.length)}`;
      rememberSavedPlan(groupId, planId, summary);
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
  }, [groupId, planId, me, handleUnauthorized, t]);

  useEffect(() => {
    if (me && !authLoading) {
      void load();
    }
  }, [me, authLoading, load]);

  useEffect(() => {
    if (!plan) return;
    const ids = new Set(plan.stops.map((s) => s.place_id));
    for (const pid of ids) {
      if (!placeDetails[pid]) {
        void getPlaceDetailCached(pid).catch(() => {});
      }
    }
  }, [plan, placeDetails, getPlaceDetailCached]);

  const stopsByDay = useMemo(() => {
    if (!plan) return [];
    const map = new Map<string, Stop[]>();
    for (const stop of plan.stops) {
      const d = extractIsoDate(stop.start);
      const arr = map.get(d) ?? [];
      arr.push(stop);
      map.set(d, arr);
    }
    return Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [plan]);

  const lowestPersonalCap = useMemo(() => {
    if (!group) return null;
    const caps = group.members
      .map((m) => m.cap_vnd)
      .filter((c): c is number => c !== null && c !== undefined);
    return caps.length > 0 ? Math.min(...caps) : null;
  }, [group]);

  const { planMarkers, planRouteCoords } = useMemo(() => {
    if (!plan) return { planMarkers: [] as MapMarkerItem[], planRouteCoords: [] as [number, number][] };
    const markers: MapMarkerItem[] = [];
    const coords: [number, number][] = [];
    plan.stops.forEach((s, idx) => {
      const p = catalogMap[s.place_id] ?? placeDetails[s.place_id]?.place;
      if (!p) return;
      markers.push({
        id: `${s.place_id}-${idx}`,
        lat: p.lat,
        lon: p.lon,
        label: String(idx + 1),
        title: locale === 'en' && p.name_en ? p.name_en : p.name,
        subtitle: `${extractHHMM(s.start)} – ${extractHHMM(s.end)}`,
        href: `/places/${encodeURIComponent(s.place_id)}`,
        tone: 'active',
      });
      coords.push([p.lon, p.lat]);
    });
    return { planMarkers: markers, planRouteCoords: coords };
  }, [plan, catalogMap, placeDetails, locale]);

  const handleSave = async () => {
    if (!plan) return;
    setSaving(true);
    setSaveError(null);
    setViolations([]);
    try {
      const updated = await updateSavedPlan(groupId, planId, plan.version, draftStops);
      setPlan(updated);
      setDraftStops(updated.stops.map((stop) => ({ ...stop, selections: stop.selections.map((selection) => ({ ...selection })) })));
      setEditing(false);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
        } else if (err.status === 409) {
          setConflict({
            attemptedSummary: `${draftStops.length} ${t.dayStopsCount(draftStops.length)}`,
            currentVersion: plan.version,
          });
        } else if (err.status === 422) {
          setViolations(err.details);
          setSaveError(err.message);
        } else {
          setSaveError(err.message);
        }
      } else {
        setSaveError(t.errGeneric);
      }
    } finally {
      setSaving(false);
    }
  };

  const handleUseLatest = async () => {
    try {
      const latest = await getSavedPlan(groupId, planId);
      setPlan(latest);
      setDraftStops(latest.stops.map((stop) => ({ ...stop, selections: stop.selections.map((selection) => ({ ...selection })) })));
      setConflict(null);
      setSaveError(null);
      setViolations([]);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) handleUnauthorized();
      else setSaveError(t.errGeneric);
    }
  };

  const updateStop = (index: number, field: 'place_id' | 'start' | 'end', value: string) => {
    setDraftStops((current) => current.map((stop, i) => (i === index ? { ...stop, [field]: field === 'place_id' ? value : `${extractIsoDate(stop.start)}T${value}:00Z` } : stop)));
  };

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const shortGroupId = formatShortGroupId(groupId);

  if (authLoading || (loading && !plan)) {
    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-responsive" style={{ padding: 20 }}>
          <div className="skeleton" style={{ height: 32, width: '50%' }} />
          <div className="skeleton" style={{ height: 140, marginTop: 18 }} />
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

  if (error || !plan) {
    return (
      <AppShell activeTab="groups" showBottomTabs={false}>
        <div className="page-narrow" style={{ padding: 20 }}>
          <ErrorNotice message={error || t.errNotFound} onRetry={() => void load()} />
          <div style={{ marginTop: 14 }}>
            <Link to={`/groups/${encodeURIComponent(groupId)}`} className="btn-outline">
              {t.groupTitle(shortGroupId)}
            </Link>
          </div>
        </div>
      </AppShell>
    );
  }

  const dates = stopsByDay.map(([d]) => d);
  const memberVnd = plan.result?.member_vnd ?? {};
  const memberIds = group ? group.members.map((m) => m.member_id) : Object.keys(memberVnd);

  const renderEditCard = (stop: Stop, index: number) => (
    <div key={`${stop.place_id}-${index}`} className="list-row" style={{ display: 'block' }}>
      <label style={{ display: 'block', fontSize: 13, fontWeight: 600 }}>
        {t.placeNameLabel}
        <input
          value={stop.place_id}
          onChange={(event) => updateStop(index, 'place_id', event.target.value)}
          style={{ width: '100%', marginTop: 6 }}
          aria-label={`${t.placeNameLabel} ${index + 1}`}
        />
      </label>
      <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
        <label style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>
          {t.startTimeLabel}
          <input
            type="time"
            value={extractHHMM(stop.start)}
            onChange={(event) => updateStop(index, 'start', event.target.value)}
            style={{ width: '100%', marginTop: 6 }}
            aria-label={`${t.startTimeLabel} ${index + 1}`}
          />
        </label>
        <label style={{ flex: 1, fontSize: 13, fontWeight: 600 }}>
          {t.endTimeLabel}
          <input
            type="time"
            value={extractHHMM(stop.end)}
            onChange={(event) => updateStop(index, 'end', event.target.value)}
            style={{ width: '100%', marginTop: 6 }}
            aria-label={`${t.endTimeLabel} ${index + 1}`}
          />
        </label>
      </div>
    </div>
  );

  const renderDayCard = (dayIso: string, dayStops: Stop[], boxed = false) => (
    <section key={dayIso} className={boxed ? 'v3-card' : undefined}>
      <h2 className="h2" style={{ marginBottom: 6, fontSize: boxed ? 20 : 18 }}>
        {formatDayHeading(dayIso, locale)}
      </h2>
      {dayStops.map((stop, idx) => {
        const p = catalogMap[stop.place_id] ?? placeDetails[stop.place_id]?.place;
        const name = p
          ? locale === 'en' && p.name_en
            ? p.name_en
            : p.name
          : stop.place_id;
        const cat = p ? categoryLabel(p.category, p.category_vi, locale) : '';
        const detailMenu = placeDetails[stop.place_id]?.menu ?? [];
        const ticketCount = stop.selections.reduce((sum, sel) => {
          const item = detailMenu.find((m) => m.item_id === sel.item_id);
          return item?.kind === 'ticket' ? sum + sel.quantity : sum;
        }, 0);
        const metaParts = [cat];
        if (ticketCount > 0) metaParts.push(t.ticketsCount(ticketCount));
        else if (p && p.ticket_price_vnd === 0) metaParts.push(t.freeLabel);
        if (p?.indoor_outdoor === 'outdoor') metaParts.push(t.outdoorSpace);

        const reportHref = `/reports?place_id=${encodeURIComponent(stop.place_id)}${
          plan?.run_id ? `&run_id=${encodeURIComponent(plan.run_id)}` : ''
        }`;

        return (
          <div
            key={`${stop.place_id}-${idx}`}
            className="list-row"
            style={{ alignItems: 'flex-start', gap: 12 }}
          >
            <span className="tabular" style={{ width: 48, fontSize: 13, fontWeight: 600, lineHeight: 1.4 }}>
              {extractHHMM(stop.start)}
              <br />
              <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>
                {extractHHMM(stop.end)}
              </span>
            </span>
            <Link
              to={`/places/${encodeURIComponent(stop.place_id)}`}
              style={{ flex: 1, minWidth: 0, textDecoration: 'none', color: 'inherit' }}
            >
              <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{name}</span>
              <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: 'var(--text-muted)' }}>
                {metaParts.filter(Boolean).join(' · ')}
              </span>
            </Link>
            <Link
              to={reportHref}
              style={{ fontSize: 12, color: 'var(--text-muted)', whiteSpace: 'nowrap', marginTop: 2 }}
            >
              {locale === 'vi' ? 'Báo lỗi' : 'Report'}
            </Link>
          </div>
        );
      })}
    </section>
  );

  const renderSpendingCard = () => (
    <div>
      <dl style={{ margin: 0, borderTop: '1px solid var(--line)' }}>
        <div className="list-row" style={{ justifyContent: 'space-between' }}>
          <dt style={{ fontSize: 14, color: 'var(--text-muted)' }}>{t.wholeGroup}</dt>
          <dd className="tabular" style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>
            {formatCurrency(plan.result.total_vnd, locale)}
          </dd>
        </div>
        {group && (
          <div className="list-row" style={{ justifyContent: 'space-between' }}>
            <dt style={{ fontSize: 14, color: 'var(--text-muted)' }}>{t.groupBudget}</dt>
            <dd className="tabular" style={{ margin: 0, fontSize: 16 }}>
              {formatCurrency(group.total_cap_vnd, locale)}
            </dd>
          </div>
        )}
      </dl>

      <section style={{ marginTop: 22 }}>
        <h2 className="h2">{t.memberSpendingTitle}</h2>
        <table className="spending-table" style={{ marginTop: 6 }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '50%' }}>
                {t.memberCol}
              </th>
              <th scope="col" style={{ width: '50%', textAlign: 'right' }}>
                {t.estVsMaxCol}
              </th>
            </tr>
          </thead>
          <tbody>
            {memberIds.map((memberId) => {
              const spent = memberVnd[memberId] ?? 0;
              return (
                <tr key={memberId}>
                  <th scope="row" style={{ fontWeight: 500 }}>
                    {memberId}
                  </th>
                  <td className="tabular" style={{ textAlign: 'right' }}>
                    {lowestPersonalCap !== null ? (
                      <>
                        {Math.round(spent).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US')}{' '}
                        <span style={{ color: 'var(--text-muted)' }}>
                          / {formatCurrency(lowestPersonalCap, locale)}
                        </span>
                      </>
                    ) : (
                      formatCurrency(spent, locale)
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" style={{ fontWeight: 700 }}>
                {t.wholeGroup}
              </th>
              <td className="tabular" style={{ textAlign: 'right', fontWeight: 700 }}>
                {formatCurrency(plan.result.total_vnd, locale)}
              </td>
            </tr>
          </tfoot>
        </table>
      </section>

      <div style={{ marginTop: 18 }}>
        <PrivacyNote text={t.savedPlanReadOnlyNote} />
      </div>

      <p style={{ margin: '16px 0 0', fontSize: 12, lineHeight: 1.6, color: 'var(--text-muted)' }}>
        {t.weatherForecast}{' '}
        <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
          Open-Meteo
        </a>{' '}
        (CC BY 4.0) · {t.mapAttribution}{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
          OpenStreetMap
        </a>
        {' · '}
        <a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">
          Wikimedia Commons
        </a>
      </p>
    </div>
  );

  return (
    <AppShell activeTab="groups" showBottomTabs={false}>
      <div className="page-responsive" style={{ paddingBottom: 40 }}>
        {/* Mobile back link */}
        <header className="mobile-only" style={{ padding: '8px 14px 0' }}>
          <Link
            to={`/groups/${encodeURIComponent(groupId)}`}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              minHeight: 44,
              color: 'var(--text)',
              textDecoration: 'none',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            <IconChevronLeft size={18} />
            {t.groupTitle(shortGroupId)}
          </Link>
        </header>

        {/* Desktop breadcrumb (D9 DesktopSaved) */}
        <p className="desktop-only" style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
          <Link
            to={`/groups/${encodeURIComponent(groupId)}`}
            style={{ color: 'var(--text-muted)', textDecoration: 'none' }}
          >
            {t.groupTitle(shortGroupId)}
          </Link>
          {' / '}
          <span>{t.breadcrumbSavedPlan}</span>
        </p>

        <section style={{ padding: '10px 20px 0' }}>
          <h1 className="h1">{t.savedPlanDefaultTitle}</h1>
          <p className="tabular" style={{ margin: '6px 0 0', fontSize: 15, color: 'var(--text-muted)' }}>
            {formatDateRange(dates)} · {t.daysCount(Math.max(1, dates.length))} ·{' '}
            {t.dayStopsCount(plan.stops.length)}
          </p>
          <p role="status" className="status-banner" style={{ margin: '14px 0 0' }}>
            <IconCheckCircle size={18} style={{ marginTop: 1 }} />
            <span>
              <b>{t.savedPlanBannerTitle}</b> {t.savedPlanBannerBody(Math.max(1, memberIds.length))}
            </span>
          </p>
          {!editing && (
            <button
              type="button"
              className="btn-outline"
              style={{ marginTop: 14, minHeight: 44 }}
              onClick={() => {
                setDraftStops(plan.stops.map((stop) => ({ ...stop, selections: stop.selections.map((selection) => ({ ...selection })) })));
                setSaveError(null);
                setViolations([]);
                setEditing(true);
              }}
            >
              {t.editSavedPlan}
            </button>
          )}
          {editing && (
            <section className="v3-card" style={{ marginTop: 18 }}>
              <h2 className="h2">{t.editSavedPlan}</h2>
              <p style={{ margin: '6px 0 14px', color: 'var(--text-muted)', fontSize: 13 }}>
                {t.savedPlanEditNote}
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {draftStops.map(renderEditCard)}
              </div>
              {saveError && <p role="alert" style={{ color: 'var(--danger)' }}>{saveError}</p>}
              {violations.length > 0 && (
                <ul role="alert" style={{ color: 'var(--danger)', paddingLeft: 20 }}>
                  {violations.map((violation, index) => (
                    <li key={`${violation.rule}-${violation.stop_index}-${index}`}>
                      {translateViolationMessage(violation, locale)}
                    </li>
                  ))}
                </ul>
              )}
              <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
                <button type="button" className="btn-outline" onClick={() => setEditing(false)} disabled={saving}>
                  {t.close}
                </button>
                <button type="button" className="btn-primary" onClick={() => void handleSave()} disabled={saving}>
                  {saving ? t.savingPlanBtn : t.saveChangesBtn}
                </button>
              </div>
            </section>
          )}
        </section>

        {/* Responsive 2-column content (stacked mobile, D9 DesktopSaved cards on desktop) */}
        <div className="split-2col" style={{ padding: '24px 20px 0' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {planMarkers.length > 0 && (
              <OsmMap
                markers={planMarkers}
                routeCoordinates={planRouteCoords}
                height={300}
                style={{ borderRadius: 20 }}
                ariaLabel={t.savedPlanDefaultTitle}
              />
            )}

            <div className="mobile-only" style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              {stopsByDay.map(([dayIso, dayStops]) => renderDayCard(dayIso, dayStops, false))}
            </div>

            <div className="desktop-only">
              <div className="schedule-days-grid">
                {stopsByDay.map(([dayIso, dayStops]) => renderDayCard(dayIso, dayStops, true))}
              </div>
            </div>
          </div>

          <aside className="sticky-col">
            <div className="v3-card">
              {renderSpendingCard()}
              <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
                <button
                  type="button"
                  className="btn-outline"
                  style={{ flex: 1, minHeight: 46 }}
                  onClick={() => void handleCopyLink()}
                >
                  {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                  {copied ? t.copied : t.copyLink}
                </button>
                <Link
                  to={`/groups/${encodeURIComponent(groupId)}/new`}
                  className="btn-primary"
                  style={{ flex: 1, minHeight: 46, fontSize: 15 }}
                >
                  {t.createNewPlan}
                </Link>
              </div>
            </div>
          </aside>
        </div>
      </div>
      <ConflictDialog
        conflict={conflict}
        loadingLatest={loading}
        onUseLatest={() => void handleUseLatest()}
        onClose={() => setConflict(null)}
      />
    </AppShell>
  );
}
