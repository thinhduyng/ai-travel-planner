import { useEffect, useState } from 'react';
import { searchPlaces, type PlaceFilters } from '../api';
import { SheetDialog } from '../components/Layout';
import { CATEGORIES, DISTRICTS, useI18n, WEEKDAYS, weekdayShort, type WeekdayKey } from '../i18n';

interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  initialFilters: PlaceFilters;
  onApply: (next: PlaceFilters) => void;
}

export function FilterSheet({ open, onClose, initialFilters, onApply }: FilterSheetProps) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState<PlaceFilters>(initialFilters);
  const [showAllCats, setShowAllCats] = useState(false);
  const [matchCount, setMatchCount] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(initialFilters);
      const selectedIdx = CATEGORIES.findIndex((c) => c.id === initialFilters.category);
      setShowAllCats(selectedIdx >= 4);
    }
  }, [open, initialFilters]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      searchPlaces(draft)
        .then((res) => {
          if (!cancelled) setMatchCount(res.places?.length ?? 0);
        })
        .catch(() => {
          if (!cancelled) setMatchCount(null);
        });
    }, 120);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, draft]);

  const visibleCategories = showAllCats ? CATEGORIES : CATEGORIES.slice(0, 4);

  const toggleCategory = (id: string) => {
    setDraft((prev) => ({ ...prev, category: prev.category === id ? undefined : id }));
  };

  const togglePrice = (lvl: string) => {
    setDraft((prev) => ({ ...prev, price_level: prev.price_level === lvl ? undefined : lvl }));
  };

  const toggleWeekday = (day: WeekdayKey) => {
    setDraft((prev) => {
      if (prev.weekday === day) {
        return { ...prev, weekday: undefined, time: undefined };
      }
      return { ...prev, weekday: day, time: prev.time || '19:30' };
    });
  };

  const handleTimeChange = (val: string) => {
    setDraft((prev) => {
      if (!val) {
        return { ...prev, weekday: undefined, time: undefined };
      }
      return { ...prev, weekday: prev.weekday || 'sat', time: val };
    });
  };

  const handleReset = () => {
    setDraft({});
  };

  const handleApply = () => {
    const cleaned: PlaceFilters = {
      category: draft.category || undefined,
      district: draft.district || undefined,
      price_level: draft.price_level || undefined,
      weekday: draft.weekday && draft.time ? draft.weekday : undefined,
      time: draft.weekday && draft.time ? draft.time : undefined,
    };
    onApply(cleaned);
    onClose();
  };

  return (
    <SheetDialog open={open} onClose={onClose} titleId="filter-sheet-title">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <h2 id="filter-sheet-title" className="h2" style={{ fontSize: 20 }}>
          {t.filterBtn}
        </h2>
        <button type="button" className="btn-text" onClick={handleReset}>
          {t.reset}
        </button>
      </div>

      {/* Category chips */}
      <div style={{ marginTop: 14 }}>
        <p style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 600 }}>{t.filterCategory}</p>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          {visibleCategories.map((c) => {
            const active = draft.category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                aria-pressed={active}
                className={`chip ${active ? 'chip-active' : ''}`}
                onClick={() => toggleCategory(c.id)}
              >
                {locale === 'vi' ? c.vi : c.en}
              </button>
            );
          })}
          {!showAllCats && (
            <button type="button" className="chip" onClick={() => setShowAllCats(true)}>
              {t.seeMore}
            </button>
          )}
        </div>
      </div>

      {/* District select */}
      <label style={{ display: 'flex', flexDirection: 'column', marginTop: 22 }}>
        <span style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 600 }}>{t.filterDistrict}</span>
        <select
          value={draft.district || ''}
          onChange={(e) => setDraft((prev) => ({ ...prev, district: e.target.value || undefined }))}
          style={{
            minHeight: 46,
            border: '1px solid var(--control-border)',
            borderRadius: 12,
            padding: '0 12px',
            fontSize: 16,
            background: '#FFFFFF',
          }}
        >
          <option value="">{t.allDistricts}</option>
          {DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </label>

      {/* Price level 1..4 */}
      <div style={{ marginTop: 22 }}>
        <p style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 600 }}>{t.filterPrice}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 6 }}>
          {(['1', '2', '3', '4'] as const).map((lvl) => (
            <button
              key={lvl}
              type="button"
              className="seg-btn"
              aria-pressed={draft.price_level === lvl}
              onClick={() => togglePrice(lvl)}
            >
              {'₫'.repeat(Number(lvl))}
            </button>
          ))}
        </div>
      </div>

      {/* Opening hours: paired weekday + time */}
      <div style={{ marginTop: 22 }}>
        <p style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 600 }}>{t.filterOpeningHours}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 4 }}>
          {WEEKDAYS.map((day) => (
            <button
              key={day}
              type="button"
              className="seg-btn"
              aria-pressed={draft.weekday === day}
              onClick={() => toggleWeekday(day)}
            >
              {weekdayShort(day, locale)}
            </button>
          ))}
        </div>
        <input
          type="time"
          value={draft.time || ''}
          onChange={(e) => handleTimeChange(e.target.value)}
          aria-label={t.timeSlotLabel}
          style={{
            marginTop: 8,
            width: '100%',
            minHeight: 46,
            border: '1px solid var(--control-border)',
            borderRadius: 12,
            padding: '0 12px',
            fontSize: 16,
            background: '#FFFFFF',
          }}
        />
        <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
          {t.filterOpeningHint}
        </p>
      </div>

      {/* Apply CTA */}
      <div style={{ marginTop: 20, paddingTop: 12 }}>
        <button type="button" className="btn-primary" style={{ minHeight: 52 }} onClick={handleApply}>
          {matchCount !== null ? t.viewFilteredPlaces(matchCount) : t.filterBtn}
        </button>
      </div>
    </SheetDialog>
  );
}
