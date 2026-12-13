import { useEffect, useMemo, useState } from 'react';
import { ApiError, getPlaceDetail, getSavedPlan, searchPlaces } from '../api';
import { formatVnd } from '../storage';
import type { MenuItem, Place, Plan, Profile, Stop } from '../types';

function toVietnamParts(iso: string): { date: string; time: string } {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
  const ict = new Date(parsed.getTime() + 7 * 60 * 60 * 1000);
  return {
    date: ict.toISOString().slice(0, 10),
    time: ict.toISOString().slice(11, 16),
  };
}

function formatDayHeading(dateStr: string, index: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return `day ${index + 1} — ${dateStr}`;
  const weekday = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][d.getUTCDay()];
  return `day ${index + 1} — ${dateStr} (${weekday})`;
}

interface PlanViewProps {
  groupId: string;
  planId: string;
  profile: Profile | null;
  onNavigate: (path: string) => void;
  onUnauthorized: () => void;
}

export function PlanView({
  groupId,
  planId,
  profile,
  onNavigate,
  onUnauthorized,
}: PlanViewProps) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [places, setPlaces] = useState<Record<string, Place>>({});
  const [menus, setMenus] = useState<Record<string, Record<string, MenuItem>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!profile) return;
    let active = true;
    setLoading(true);
    setError(null);
    Promise.all([getSavedPlan(groupId, planId), searchPlaces({})])
      .then(([p, catalog]) => {
        if (!active) return;
        setPlan(p);
        const map: Record<string, Place> = {};
        for (const pl of catalog.places) map[pl.id] = pl;
        setPlaces(map);

        const uniquePlaceIds = Array.from(new Set(p.stops.map((s) => s.place_id)));
        return Promise.all(
          uniquePlaceIds.map((id) =>
            getPlaceDetail(id)
              .then((res) => [id, res.menu] as const)
              .catch(() => [id, [] as MenuItem[]] as const),
          ),
        ).then((entries) => {
          if (!active) return;
          const menuLookup: Record<string, Record<string, MenuItem>> = {};
          for (const [id, list] of entries) {
            const byItem: Record<string, MenuItem> = {};
            for (const item of list) byItem[item.item_id] = item;
            menuLookup[id] = byItem;
          }
          setMenus(menuLookup);
        });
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
            : 'Could not load saved plan.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [groupId, planId, profile?.id]);

  const days = useMemo(() => {
    if (!plan) return [];
    const order: string[] = [];
    const map: Record<string, Stop[]> = {};
    for (const s of plan.stops) {
      const { date } = toVietnamParts(s.start);
      if (!map[date]) {
        map[date] = [];
        order.push(date);
      }
      map[date].push(s);
    }
    order.sort();
    return order.map((date) => ({ date, stops: map[date] }));
  }, [plan]);

  if (!profile) {
    return (
      <section className="sheet">
        <p className="section-label">shared group itinerary</p>
        <h1>Sign in Required</h1>
        <p className="muted">Sign in as a group member to view this published itinerary.</p>
        <button type="button" className="btn-primary" onClick={() => onNavigate('/login')}>
          Sign in
        </button>
      </section>
    );
  }

  return (
    <div>
      <div className="row-between no-print" style={{ marginBottom: 12 }}>
        <button
          type="button"
          className="btn-secondary"
          onClick={() => onNavigate(`/groups/${groupId}`)}
        >
          Back to Group {groupId}
        </button>
        {plan && (
          <button type="button" className="btn-secondary" onClick={() => window.print()}>
            Print A4
          </button>
        )}
      </div>

      {error && (
        <div className="alert-red" role="alert">
          {error}
        </div>
      )}
      {loading && <p className="muted">Loading shared itinerary...</p>}

      {plan && (
        <div>
          <section className="sheet">
            <p className="section-label">
              published group itinerary · ho chi minh city · v{plan.version}
            </p>
            <h1>
              Plan <span className="mono">{plan.id}</span>
            </h1>
            <p className="muted" style={{ marginTop: 0 }}>
              Group <span className="mono">{plan.group_id}</span> · Validated in backend ·{' '}
              {plan.stops.length} stops across {days.length} day(s)
            </p>

            <div style={{ maxWidth: 460, marginTop: 12 }}>
              <h3>Validated Spending</h3>
              <table>
                <thead>
                  <tr>
                    <th>Member</th>
                    <th className="num">Total Spend</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(plan.result.member_vnd ?? {}).map(([memberId, amount]) => (
                    <tr key={memberId}>
                      <td className="mono">{memberId}</td>
                      <td className="num">{formatVnd(amount)}</td>
                    </tr>
                  ))}
                  <tr>
                    <td>
                      <strong>Group Total</strong>
                    </td>
                    <td className="num">
                      <strong>{formatVnd(plan.result.total_vnd)}</strong>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>

          {days.map((day, dayIdx) => (
            <div key={day.date}>
              <hr className="day-rule" />
              <p className="day-label">{formatDayHeading(day.date, dayIdx)}</p>
              <table>
                <thead>
                  <tr>
                    <th className="timetable-time">Time (ICT)</th>
                    <th className="timetable-place">Place &amp; Address</th>
                    <th>Selections &amp; Checked Prices</th>
                  </tr>
                </thead>
                <tbody>
                  {day.stops.map((s, idx) => {
                    const pl = places[s.place_id];
                    const itemMap = menus[s.place_id] ?? {};
                    const st = toVietnamParts(s.start);
                    const en = toVietnamParts(s.end);
                    return (
                      <tr key={idx}>
                        <td className="timetable-time">
                          {st.time}–{en.time}
                        </td>
                        <td className="timetable-place">
                          <strong>{pl ? pl.name : s.place_id}</strong>{' '}
                          <span className="mono muted">({s.place_id})</span>
                          {pl && (
                            <div className="muted">
                              {pl.address} · {pl.district} · {pl.indoor_outdoor}
                            </div>
                          )}
                        </td>
                        <td>
                          {s.selections.map((sel, j) => {
                            const item = itemMap[sel.item_id];
                            const lineTotal =
                              item && item.price_vnd !== null
                                ? formatVnd(item.price_vnd * sel.quantity)
                                : '';
                            return (
                              <div key={j} className="mono">
                                {sel.member_id}: {item ? item.name : sel.item_id} x {sel.quantity}
                                {lineTotal ? ` — ${lineTotal}` : ''}
                              </div>
                            );
                          })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
