import { useMemo, useState } from 'react';
import { IconChevronLeft, IconChevronRight } from './Icons';
import { useI18n, WEEKDAYS, weekdayShort } from '../i18n';

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function toIso(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function addDaysIso(isoDate: string, delta: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return dt.toISOString().slice(0, 10);
}

export function daysBetweenIso(a: string, b: string): number {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return Math.round(
    (Date.UTC(yb, mb - 1, db) - Date.UTC(ya, ma - 1, da)) / (24 * 3600 * 1000),
  );
}

export function buildConsecutiveDates(startIso: string, endIso: string): string[] {
  const count = Math.max(0, Math.min(6, daysBetweenIso(startIso, endIso)));
  return Array.from({ length: count + 1 }, (_, i) => addDaysIso(startIso, i));
}

interface DateRangeCalendarProps {
  minDateIso: string;
  rangeStart: string;
  rangeEnd: string;
  maxDays?: number;
  onChangeRange: (start: string, end: string) => void;
}

export function DateRangeCalendar({
  minDateIso,
  rangeStart,
  rangeEnd,
  maxDays = 7,
  onChangeRange,
}: DateRangeCalendarProps) {
  const { t, locale } = useI18n();
  const [viewMonth, setViewMonth] = useState<{ year: number; month: number }>(() => {
    const [y, m] = rangeStart.split('-').map(Number);
    return { year: y, month: m };
  });
  const [selectingEnd, setSelectingEnd] = useState(false);

  const cells = useMemo(() => {
    const { year, month } = viewMonth;
    const firstDay = new Date(Date.UTC(year, month - 1, 1));
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    // Monday=0 .. Sunday=6
    const offset = (firstDay.getUTCDay() + 6) % 7;
    const list: ({ iso: string; day: number } | null)[] = [];
    for (let i = 0; i < offset; i += 1) list.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      list.push({ iso: toIso(year, month, d), day: d });
    }
    return list;
  }, [viewMonth]);

  const shiftMonth = (delta: number) => {
    setViewMonth((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 1));
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
    });
  };

  const handleDayClick = (iso: string) => {
    if (iso < minDateIso) return;
    if (!selectingEnd) {
      onChangeRange(iso, iso);
      setSelectingEnd(true);
      return;
    }
    if (iso < rangeStart) {
      const span = daysBetweenIso(iso, rangeStart);
      if (span < maxDays) {
        onChangeRange(iso, rangeStart);
        setSelectingEnd(false);
      } else {
        onChangeRange(iso, iso);
      }
      return;
    }
    const span = daysBetweenIso(rangeStart, iso);
    if (span < maxDays) {
      onChangeRange(rangeStart, iso);
      setSelectingEnd(false);
    } else {
      // Clamp or start fresh range
      onChangeRange(iso, iso);
    }
  };

  const canGoPrev = useMemo(() => {
    const [minY, minM] = minDateIso.split('-').map(Number);
    return viewMonth.year > minY || (viewMonth.year === minY && viewMonth.month > minM);
  }, [viewMonth, minDateIso]);

  return (
    <div className="cal-card">
      <div className="cal-header">
        <button
          type="button"
          className="icon-btn"
          aria-label={t.prevWeek}
          disabled={!canGoPrev}
          onClick={() => shiftMonth(-1)}
          style={{ width: 40, height: 40, opacity: canGoPrev ? 1 : 0.3 }}
        >
          <IconChevronLeft size={18} />
        </button>
        <span style={{ fontSize: 15, fontWeight: 600 }}>
          {t.monthYear(viewMonth.month, viewMonth.year)}
        </span>
        <button
          type="button"
          className="icon-btn"
          aria-label={t.nextWeek}
          onClick={() => shiftMonth(1)}
          style={{ width: 40, height: 40 }}
        >
          <IconChevronRight size={18} />
        </button>
      </div>

      <div className="cal-grid cal-weekdays" aria-hidden="true">
        {WEEKDAYS.map((wk) => (
          <span key={wk} className="cal-weekday-lbl">
            {weekdayShort(wk, locale)}
          </span>
        ))}
      </div>

      <div className="cal-grid">
        {cells.map((cell, idx) => {
          if (!cell) return <span key={`empty-${idx}`} />;
          const isPast = cell.iso < minDateIso;
          const isStart = cell.iso === rangeStart;
          const isEnd = cell.iso === rangeEnd;
          const isInRange = cell.iso >= rangeStart && cell.iso <= rangeEnd;
          const isToday = cell.iso === minDateIso;

          let cls = 'cal-day';
          if (isStart || isEnd) cls += ' cal-day--edge';
          else if (isInRange) cls += ' cal-day--in';
          if (isToday && !isInRange) cls += ' cal-day--today';

          return (
            <button
              key={cell.iso}
              type="button"
              className={cls}
              disabled={isPast}
              aria-pressed={isInRange}
              onClick={() => handleDayClick(cell.iso)}
            >
              <span className="tabular">{cell.day}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
