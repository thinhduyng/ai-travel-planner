import { useEffect, useRef } from 'react';
import {
  getVietnamNowParts,
  useI18n,
  WEEKDAYS,
  weekdayShort,
  type WeekdayKey,
} from '../i18n';

const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 15, 30, 45];
const ITEM_H = 36;

interface WheelColumnProps<T extends string | number> {
  items: readonly T[];
  value: T;
  onChange: (next: T) => void;
  formatLabel: (item: T) => string;
  ariaLabel: string;
}

function WheelColumn<T extends string | number>({
  items,
  value,
  onChange,
  formatLabel,
  ariaLabel,
}: WheelColumnProps<T>) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const selectedIndex = Math.max(0, items.indexOf(value));

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const targetTop = selectedIndex * ITEM_H;
    if (Math.abs(el.scrollTop - targetTop) > 2) {
      el.scrollTo({ top: targetTop, behavior: 'smooth' });
    }
  }, [selectedIndex]);

  const handleScroll = () => {
    const el = listRef.current;
    if (!el) return;
    if (scrollTimerRef.current !== null) {
      window.clearTimeout(scrollTimerRef.current);
    }
    scrollTimerRef.current = window.setTimeout(() => {
      const idx = Math.max(0, Math.min(items.length - 1, Math.round(el.scrollTop / ITEM_H)));
      if (items[idx] !== value) {
        onChange(items[idx]);
      }
      el.scrollTo({ top: idx * ITEM_H, behavior: 'smooth' });
    }, 90);
  };

  return (
    <div
      ref={listRef}
      role="listbox"
      aria-label={ariaLabel}
      className="wheel-col"
      onScroll={handleScroll}
    >
      {/* Top & bottom 2-slot spacers so first/last items center inside the highlight band */}
      <div style={{ height: ITEM_H * 2, flex: 'none' }} aria-hidden="true" />
      {items.map((item, idx) => {
        const dist = Math.abs(idx - selectedIndex);
        const opacity = dist === 0 ? 1 : dist === 1 ? 0.55 : 0.25;
        const selected = dist === 0;
        return (
          <button
            key={String(item)}
            type="button"
            role="option"
            aria-selected={selected}
            className={`wheel-item ${selected ? 'wheel-item--selected' : ''}`}
            style={{ opacity }}
            onClick={() => onChange(item)}
          >
            {formatLabel(item)}
          </button>
        );
      })}
      <div style={{ height: ITEM_H * 2, flex: 'none' }} aria-hidden="true" />
    </div>
  );
}

export interface OpenAtValue {
  weekday: WeekdayKey;
  time: string; // HH:MM
}

interface OpenAtWheelPickerProps {
  value: OpenAtValue | null;
  onChange: (next: OpenAtValue) => void;
  openNowActive: boolean;
  onToggleOpenNow: (next: boolean) => void;
  bordered?: boolean;
}

function parseTimeParts(time: string | undefined): { hour: number; minute: number } {
  if (!time) return { hour: 19, minute: 30 };
  const [hStr, mStr] = time.split(':');
  const h = Math.max(0, Math.min(23, Number(hStr) || 0));
  const rawM = Number(mStr) || 0;
  const closestM = MINUTES.reduce((best, m) =>
    Math.abs(m - rawM) < Math.abs(best - rawM) ? m : best,
  );
  return { hour: h, minute: closestM };
}

function formatTimeParts(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function OpenAtWheelPicker({
  value,
  onChange,
  openNowActive,
  onToggleOpenNow,
  bordered = false,
}: OpenAtWheelPickerProps) {
  const { t, locale } = useI18n();

  const weekday: WeekdayKey = value?.weekday ?? 'sat';
  const { hour, minute } = parseTimeParts(value?.time);

  const handleToggleSwitch = () => {
    const next = !openNowActive;
    onToggleOpenNow(next);
    if (next) {
      const now = getVietnamNowParts();
      onChange({
        weekday: now.weekday,
        time: formatTimeParts(now.hour, now.minute),
      });
    }
  };

  const updateParts = (nextDay: WeekdayKey, nextHour: number, nextMin: number) => {
    if (openNowActive) onToggleOpenNow(false);
    onChange({
      weekday: nextDay,
      time: formatTimeParts(nextHour, nextMin),
    });
  };

  return (
    <div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          minHeight: 44,
          fontSize: 15,
        }}
      >
        <span>{t.openNow}</span>
        <button
          type="button"
          role="switch"
          aria-checked={openNowActive}
          aria-label={t.openNow}
          className={`toggle-switch ${openNowActive ? 'toggle-switch--on' : ''}`}
          onClick={handleToggleSwitch}
        >
          <span />
        </button>
      </div>

      <div
        style={{
          marginTop: 8,
          ...(bordered
            ? {
                padding: '10px 8px',
                border: '1px solid var(--line)',
                borderRadius: 16,
              }
            : {}),
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
            marginBottom: 4,
          }}
        >
          <span style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
            {t.wheelDayCol}
          </span>
          <span style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
            {t.wheelHourCol}
          </span>
          <span style={{ textAlign: 'center', fontSize: 12, fontWeight: 600, color: 'var(--text-muted)' }}>
            {t.wheelMinuteCol}
          </span>
        </div>

        <div className="wheel-wrap">
          <span className="wheel-band" aria-hidden="true" />
          <WheelColumn
            items={WEEKDAYS}
            value={weekday}
            onChange={(d) => updateParts(d, hour, minute)}
            formatLabel={(d) => weekdayShort(d, locale)}
            ariaLabel={t.wheelDayCol}
          />
          <WheelColumn
            items={HOURS}
            value={hour}
            onChange={(h) => updateParts(weekday, h, minute)}
            formatLabel={(h) => String(h).padStart(2, '0')}
            ariaLabel={t.wheelHourCol}
          />
          <WheelColumn
            items={MINUTES}
            value={minute}
            onChange={(m) => updateParts(weekday, hour, m)}
            formatLabel={(m) => String(m).padStart(2, '0')}
            ariaLabel={t.wheelMinuteCol}
          />
        </div>
      </div>

      <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
        {t.vietnamTimeNote}
      </p>
    </div>
  );
}
