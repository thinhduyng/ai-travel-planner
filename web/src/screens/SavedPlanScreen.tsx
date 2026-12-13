import { useCallback, useEffect, useMemo, useState } from 'react';
import { ApiError, getGroup, getSavedPlan } from '../api';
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

  const renderDayCard = (dayIso: string, dayStops: Stop[]) => (
    <section key={dayIso}>
      <h2 className="h2" style={{ marginBottom: 6 }}>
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

        return (
          <Link
            key={`${stop.place_id}-${idx}`}
            to={`/places/${encodeURIComponent(stop.place_id)}`}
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
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>{name}</span>
              <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: 'var(--text-muted)' }}>
                {metaParts.filter(Boolean).join(' · ')}
              </span>
            </span>
          </Link>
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
        {/* Header bar */}
        <header style={{ padding: '8px 14px 0' }}>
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

        <section
          style={{
            padding: '6px 20px 0',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 16,
          }}
        >
          <div>
            <h1 className="h1">{t.savedPlanDefaultTitle}</h1>
            <p className="tabular" style={{ margin: '6px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
              {formatDateRange(dates)} · {t.daysCount(Math.max(1, dates.length))} ·{' '}
              {t.dayStopsCount(plan.stops.length)}
            </p>
            <p role="status" className="status-banner" style={{ margin: '12px 0 0' }}>
              <IconCheckCircle size={18} style={{ marginTop: 1 }} />
              <span>
                <b>{t.savedPlanBannerTitle}</b> {t.savedPlanBannerBody(Math.max(1, memberIds.length))}
              </span>
            </p>
          </div>

          <div className="desktop-only-flex" style={{ gap: 10 }}>
            <button
              type="button"
              className="btn-outline"
              style={{ width: 'auto', minHeight: 46, padding: '0 18px' }}
              onClick={() => void handleCopyLink()}
            >
              {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
              {copied ? t.copied : t.copyLink}
            </button>
            <Link
              to={`/groups/${encodeURIComponent(groupId)}/new`}
              className="btn-primary"
              style={{ width: 'auto', minHeight: 46, padding: '0 20px', fontSize: 15 }}
            >
              {t.createNewPlan}
            </Link>
          </div>
        </section>

        {/* Responsive 2-column content (stacked mobile, 2-col desktop) */}
        <div className="split-2col" style={{ padding: '22px 20px 0' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
            {planMarkers.length > 0 && (
              <OsmMap
                markers={planMarkers}
                routeCoordinates={planRouteCoords}
                height={300}
                style={{ borderRadius: 16 }}
                ariaLabel={t.savedPlanDefaultTitle}
              />
            )}

            <div className="schedule-days-grid">
              {stopsByDay.map(([dayIso, dayStops]) => renderDayCard(dayIso, dayStops))}
            </div>
          </div>

          <aside className="sticky-col">
            <div className="surface-card">{renderSpendingCard()}</div>
          </aside>
        </div>

        {/* Mobile bottom actions */}
        <div className="mobile-only" style={{ padding: '18px 20px 0' }}>
          <div style={{ display: 'flex', gap: 8 }}>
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
      </div>
    </AppShell>
  );
}
