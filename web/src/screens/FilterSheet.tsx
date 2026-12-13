import { useEffect, useState } from 'react';
import { searchPlaces, type PlaceFilters } from '../api';
import { SheetDialog } from '../components/Layout';
import { OpenAtWheelPicker, type OpenAtValue } from '../components/OpenAtWheelPicker';
import {
  CATEGORIES,
  DISTRICTS,
  PRICE_SEGMENTS,
  useI18n,
  type WeekdayKey,
} from '../i18n';

interface FilterSheetProps {
  open: boolean;
  onClose: () => void;
  initialFilters: PlaceFilters;
  onApply: (next: PlaceFilters) => void;
}

export function FilterSheet({ open, onClose, initialFilters, onApply }: FilterSheetProps) {
  const { t, locale } = useI18n();
  const [draft, setDraft] = useState<PlaceFilters>(initialFilters);
  const [openNowActive, setOpenNowActive] = useState(false);
  const [showAllCats, setShowAllCats] = useState(false);
  const [matchCount, setMatchCount] = useState<number | null>(null);

  useEffect(() => {
    if (open) {
      setDraft(initialFilters);
      setOpenNowActive(false);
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

  const openAtValue: OpenAtValue | null =
    draft.weekday && draft.time
      ? { weekday: draft.weekday as WeekdayKey, time: draft.time }
      : null;

  const handleReset = () => {
    setDraft({});
    setOpenNowActive(false);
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

      {/* Category chips (single choice) */}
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

      {/* Price segment (Phân khúc: words only, 2x2 grid) */}
      <div style={{ marginTop: 22 }}>
        <p style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 600 }}>{t.priceSegmentLabel}</p>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 6 }}>
          {PRICE_SEGMENTS.map((seg) => (
            <button
              key={seg.level}
              type="button"
              className="seg-btn"
              aria-pressed={draft.price_level === seg.level}
              onClick={() => togglePrice(seg.level)}
            >
              {locale === 'vi' ? seg.vi : seg.en}
            </button>
          ))}
        </div>
      </div>

      {/* Open at: iOS-style 3-column wheel picker + Đang mở cửa switch */}
      <div style={{ marginTop: 22 }}>
        <p style={{ margin: '0 0 2px', fontSize: 15, fontWeight: 600 }}>{t.openAtLabel}</p>
        <OpenAtWheelPicker
          value={openAtValue}
          onChange={(next) =>
            setDraft((prev) => ({ ...prev, weekday: next.weekday, time: next.time }))
          }
          openNowActive={openNowActive}
          onToggleOpenNow={(active) => {
            setOpenNowActive(active);
            if (!active) {
              setDraft((prev) => ({ ...prev, weekday: undefined, time: undefined }));
            }
          }}
          bordered
        />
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
