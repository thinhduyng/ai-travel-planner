import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CategoryIcon,
  IconChevronDown,
  IconChevronRight,
} from '../components/Icons';
import { AppShell, BrandLogo, SheetDialog } from '../components/Layout';
import { OpenAtWheelPicker, type OpenAtValue } from '../components/OpenAtWheelPicker';
import { useApp } from '../context';
import {
  CATEGORIES,
  DISTRICTS,
  useI18n,
  weekdayShort,
} from '../i18n';
import { Link, useRouter } from '../router';

const FEATURED_CATEGORIES = [
  { id: 'street_food', vi: 'Ẩm thực đường phố', en: 'Street food' },
  { id: 'cafe', vi: 'Cà phê', en: 'Cafe' },
  { id: 'museum', vi: 'Bảo tàng', en: 'Museum' },
  { id: 'landmark', vi: 'Địa danh', en: 'Landmark' },
];

export function HomeScreen() {
  const { me, catalogPlaces } = useApp();
  const { t, locale } = useI18n();
  const { navigate } = useRouter();

  const [district, setDistrict] = useState('');
  const [category, setCategory] = useState('');
  const [openAt, setOpenAt] = useState<OpenAtValue | null>(null);
  const [openNowActive, setOpenNowActive] = useState(false);

  // Desktop popover & mobile sheet for quick-search "Mở cửa lúc"
  const [timePopoverOpen, setTimePopoverOpen] = useState(false);
  const [timeSheetOpen, setTimeSheetOpen] = useState(false);
  const [draftOpenAt, setDraftOpenAt] = useState<OpenAtValue>({ weekday: 'sat', time: '19:30' });
  const timePopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!timePopoverOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (timePopoverRef.current && !timePopoverRef.current.contains(e.target as Node)) {
        setTimePopoverOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTimePopoverOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [timePopoverOpen]);

  const totalCatalogCount = catalogPlaces.length || 150;
  const startPlanTarget = me ? '/groups' : '/signin?next=/groups';

  const handleQuickSearch = (e: FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (district) params.set('district', district);
    if (category) params.set('category', category);
    if (openAt) {
      params.set('weekday', openAt.weekday);
      params.set('time', openAt.time);
    }
    const qs = params.toString();
    navigate(qs ? `/explore?${qs}` : '/explore');
  };

  const openAtDisplay = openAt
    ? `${weekdayShort(openAt.weekday, locale)} · ${openAt.time}`
    : t.chooseTimePlaceholder;

  return (
    <AppShell activeTab="home">
      {/* ==================== MOBILE HOME (M1 v3) ==================== */}
      <div className="mobile-only page-narrow" style={{ paddingBottom: 24 }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 20px' }}>
          <BrandLogo compact />
          {me ? (
            <Link
              to="/account"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                textDecoration: 'none',
                color: 'var(--text)',
                fontSize: 14,
                fontWeight: 600,
              }}
            >
              <span className="avatar-circle" style={{ width: 32, height: 32 }}>
                {me.id.slice(0, 1).toUpperCase()}
              </span>
              <span>{me.id}</span>
            </Link>
          ) : (
            <Link
              to="/signin"
              style={{ fontSize: 15, fontWeight: 600, textDecoration: 'none', padding: '10px 0' }}
            >
              {t.signIn}
            </Link>
          )}
        </header>

        {/* Hero band */}
        <section className="tile-band" style={{ padding: '20px 16px 48px' }}>
          <div
            style={{
              background: 'var(--bg-page)',
              borderRadius: 18,
              padding: '22px 18px',
              border: '1px solid var(--line-card)',
            }}
          >
            <h1 className="h1" style={{ fontSize: 30, lineHeight: 1.2 }}>
              {t.heroTitle}
            </h1>
            <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
              {t.heroSubtitleMobile}
            </p>
            <div style={{ marginTop: 18 }}>
              <Link to={startPlanTarget} className="btn-primary">
                {t.startPlanning}
              </Link>
            </div>
          </div>
        </section>

        {/* Overlapping Quick-Search card */}
        <form
          aria-label={t.quickSearchAria}
          onSubmit={handleQuickSearch}
          style={{
            margin: '-28px 16px 0',
            position: 'relative',
            background: '#FFFFFF',
            border: '1px solid var(--line)',
            borderRadius: 18,
            padding: '18px 16px',
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
            boxShadow: '0 8px 24px rgba(28,36,32,.08)',
          }}
        >
          <label className="qs-field">
            {t.filterDistrict}
            <select value={district} onChange={(e) => setDistrict(e.target.value)}>
              <option value="">{t.chooseDistrictPlaceholder}</option>
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <div className="qs-field">
            <span>{t.openAtLabel}</span>
            <button
              type="button"
              className="qs-trigger"
              onClick={() => {
                setDraftOpenAt(openAt ?? { weekday: 'sat', time: '19:30' });
                setTimeSheetOpen(true);
              }}
            >
              <span style={{ color: openAt ? 'var(--text)' : 'var(--text-muted)' }}>
                {openAtDisplay}
              </span>
              <IconChevronDown size={16} style={{ color: 'var(--text-muted)' }} />
            </button>
          </div>

          <label className="qs-field">
            {t.categoryFieldLabel}
            <select value={category} onChange={(e) => setCategory(e.target.value)}>
              <option value="">{t.chooseCategoryPlaceholder}</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {locale === 'vi' ? c.vi : c.en}
                </option>
              ))}
            </select>
          </label>

          <button type="submit" className="btn-primary">
            {t.navExplore}
          </button>
        </form>

        {/* Teaser: Khám phá Sài Gòn + 4 category cards */}
        <section aria-labelledby="kp-m" style={{ padding: '32px 0 0' }}>
          <div style={{ padding: '0 20px' }}>
            <h2 id="kp-m" className="font-display" style={{ margin: 0, fontSize: 26 }}>
              {t.exploreSaigonTitle}
            </h2>
            <p style={{ margin: '8px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
              {t.homeTeaserSubtitle(totalCatalogCount)}
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              gap: 12,
              overflowX: 'auto',
              padding: '16px 20px 4px',
              scrollbarWidth: 'none',
            }}
          >
            {FEATURED_CATEGORIES.map((c) => (
              <Link
                key={c.id}
                to={`/explore?category=${encodeURIComponent(c.id)}`}
                style={{
                  width: 164,
                  flex: 'none',
                  display: 'block',
                  textDecoration: 'none',
                  color: 'var(--text)',
                  background: '#FFFFFF',
                  border: '1px solid var(--line)',
                  borderRadius: 16,
                  overflow: 'hidden',
                }}
              >
                <span
                  className="tile-soft-bg"
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    height: 110,
                  }}
                >
                  <span
                    style={{
                      width: 52,
                      height: 52,
                      borderRadius: '50%',
                      background: '#FFFFFF',
                      color: 'var(--green)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <CategoryIcon category={c.id} size={24} />
                  </span>
                </span>
                <span
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 6,
                    padding: '12px 14px',
                    fontSize: 15,
                    fontWeight: 600,
                  }}
                >
                  <span>{locale === 'vi' ? c.vi : c.en}</span>
                  <IconChevronRight size={16} style={{ color: 'var(--green)' }} />
                </span>
              </Link>
            ))}
          </div>

          <div style={{ padding: '14px 20px 0' }}>
            <Link to="/explore" className="btn-outline" style={{ minHeight: 46 }}>
              {t.seeAllPlacesCount(totalCatalogCount)}
            </Link>
          </div>
        </section>

        {/* 3 steps */}
        <section aria-labelledby="b3-m" style={{ padding: '32px 20px 0' }}>
          <h2 id="b3-m" className="font-display" style={{ margin: '0 0 14px', fontSize: 22 }}>
            {t.threeStepsTitle}
          </h2>
          <ol
            style={{
              listStyle: 'none',
              margin: 0,
              padding: 0,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
              fontSize: 15,
              lineHeight: 1.45,
            }}
          >
            {[
              [1, t.step1Short, t.step1Desc],
              [2, t.step2Short, t.step2Desc],
              [3, t.step3Short, t.step3Desc],
            ].map(([num, title, desc]) => (
              <li key={String(num)} style={{ display: 'flex', gap: 12 }}>
                <span
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: '50%',
                    background: 'var(--green)',
                    color: '#FFFFFF',
                    fontSize: 13,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flex: 'none',
                  }}
                >
                  {num}
                </span>
                <span>
                  <b style={{ fontWeight: 600 }}>{title}</b>
                  <br />
                  <span style={{ color: 'var(--text-muted)', fontSize: 14 }}>{desc}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* ==================== DESKTOP HOME (D1 v3) ==================== */}
      <div className="desktop-only">
        <section className="tile-band" aria-labelledby="hh-d">
          <div style={{ maxWidth: 1280, margin: '0 auto', padding: '48px 32px 96px' }}>
            <div
              style={{
                maxWidth: 640,
                background: 'var(--bg-page)',
                border: '1px solid var(--line-card)',
                borderRadius: 20,
                padding: '36px 40px',
              }}
            >
              <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>{t.cityName}</p>
              <h1
                id="hh-d"
                className="font-display"
                style={{ margin: '10px 0 0', fontSize: 48, lineHeight: 1.1 }}
              >
                {t.heroTitle}
              </h1>
              <p style={{ margin: '16px 0 0', fontSize: 17, lineHeight: 1.6, color: 'var(--text-muted)' }}>
                {t.heroSubtitleDesktop}
              </p>
              <Link
                to={startPlanTarget}
                className="btn-primary"
                style={{ width: 'auto', marginTop: 26, padding: '0 26px' }}
              >
                {t.startPlanning}
              </Link>
            </div>
          </div>
        </section>

        {/* Overlapping Quick-Search bar */}
        <form
          aria-label={t.quickSearchAria}
          onSubmit={handleQuickSearch}
          style={{
            maxWidth: 1120,
            margin: '-56px auto 0',
            position: 'relative',
            background: '#FFFFFF',
            border: '1px solid var(--line)',
            borderRadius: 20,
            padding: '24px 28px',
            display: 'flex',
            flexWrap: 'wrap',
            gap: 16,
            alignItems: 'flex-end',
            boxShadow: '0 10px 30px rgba(28,36,32,.10)',
          }}
        >
          <label className="qs-field" style={{ flex: '1 1 220px' }}>
            {t.filterDistrict}
            <select
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              style={{ minHeight: 50, padding: '0 14px' }}
            >
              <option value="">{t.chooseDistrictPlaceholder}</option>
              {DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </label>

          <div ref={timePopoverRef} className="qs-field" style={{ flex: '1 1 220px', position: 'relative' }}>
            <span>{t.openAtLabel}</span>
            <button
              type="button"
              className="qs-trigger"
              style={{ minHeight: 50, padding: '0 14px' }}
              aria-expanded={timePopoverOpen}
              onClick={() => {
                setDraftOpenAt(openAt ?? { weekday: 'sat', time: '19:30' });
                setTimePopoverOpen((v) => !v);
              }}
            >
              <span style={{ color: openAt ? 'var(--text)' : 'var(--text-muted)' }}>
                {openAtDisplay}
              </span>
              <IconChevronDown size={16} style={{ color: 'var(--text-muted)' }} />
            </button>

            {timePopoverOpen && (
              <div
                role="dialog"
                aria-label={t.openAtLabel}
                style={{
                  position: 'absolute',
                  top: 'calc(100% + 8px)',
                  left: 0,
                  width: 340,
                  background: '#FFFFFF',
                  border: '1px solid var(--line)',
                  borderRadius: 18,
                  padding: '16px 18px 18px',
                  boxShadow: '0 12px 32px rgba(28,36,32,.16)',
                  zIndex: 30,
                  textTransform: 'none',
                  letterSpacing: 0,
                  fontWeight: 400,
                  color: 'var(--text)',
                }}
              >
                <OpenAtWheelPicker
                  value={draftOpenAt}
                  onChange={setDraftOpenAt}
                  openNowActive={openNowActive}
                  onToggleOpenNow={setOpenNowActive}
                />
                <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn-outline"
                    style={{ width: 'auto', minHeight: 42, padding: '0 16px', fontSize: 14 }}
                    onClick={() => {
                      setOpenAt(null);
                      setOpenNowActive(false);
                      setTimePopoverOpen(false);
                    }}
                  >
                    {t.reset}
                  </button>
                  <button
                    type="button"
                    className="btn-primary btn-primary-sm"
                    style={{ minHeight: 42, padding: '0 18px' }}
                    onClick={() => {
                      setOpenAt(draftOpenAt);
                      setTimePopoverOpen(false);
                    }}
                  >
                    {t.apply}
                  </button>
                </div>
              </div>
            )}
          </div>

          <label className="qs-field" style={{ flex: '1 1 220px' }}>
            {t.categoryFieldLabel}
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              style={{ minHeight: 50, padding: '0 14px' }}
            >
              <option value="">{t.chooseCategoryPlaceholder}</option>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {locale === 'vi' ? c.vi : c.en}
                </option>
              ))}
            </select>
          </label>

          <button type="submit" className="btn-primary" style={{ width: 'auto', padding: '0 28px' }}>
            {t.navExplore}
          </button>
        </form>

        {/* Teaser container: Khám phá Sài Gòn + 4 category cards */}
        <section aria-labelledby="kp-d" style={{ maxWidth: 1280, margin: '56px auto 0', padding: '0 32px' }}>
          <div
            style={{
              background: '#FFFFFF',
              border: '1px solid var(--line)',
              borderRadius: 24,
              padding: 40,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 36,
              alignItems: 'center',
            }}
          >
            <div style={{ flex: '1 1 300px', maxWidth: 360 }}>
              <h2 id="kp-d" className="font-display" style={{ margin: 0, fontSize: 40, lineHeight: 1.15 }}>
                {t.exploreSaigonTitle}
              </h2>
              <p style={{ margin: '14px 0 0', fontSize: 16, lineHeight: 1.6, color: 'var(--text-muted)' }}>
                {t.homeTeaserSubtitle(totalCatalogCount)}
              </p>
              <Link
                to="/explore"
                className="btn-primary"
                style={{ width: 'auto', marginTop: 24, padding: '0 24px' }}
              >
                {t.seeAllPlacesCount(totalCatalogCount)}
                <IconChevronRight size={18} />
              </Link>
            </div>

            <div
              style={{
                flex: '3 1 560px',
                minWidth: 0,
                display: 'grid',
                gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                gap: 16,
              }}
            >
              {FEATURED_CATEGORIES.map((c) => (
                <Link
                  key={c.id}
                  to={`/explore?category=${encodeURIComponent(c.id)}`}
                  className="place-card-desktop"
                  style={{ borderRadius: 16 }}
                >
                  <span
                    className="tile-soft-bg"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      height: 150,
                    }}
                  >
                    <span
                      style={{
                        width: 52,
                        height: 52,
                        borderRadius: '50%',
                        background: '#FFFFFF',
                        color: 'var(--green)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <CategoryIcon category={c.id} size={24} />
                    </span>
                  </span>
                  <span
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                      padding: '12px 14px',
                      fontSize: 15,
                      fontWeight: 600,
                    }}
                  >
                    <span>{locale === 'vi' ? c.vi : c.en}</span>
                    <IconChevronRight size={16} style={{ color: 'var(--green)' }} />
                  </span>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* 3 steps grid */}
        <section
          aria-labelledby="b3-d"
          style={{ maxWidth: 1280, margin: '56px auto 0', padding: '0 32px 64px' }}
        >
          <h2 id="b3-d" className="font-display" style={{ margin: 0, fontSize: 34 }}>
            {t.threeStepsTitle}
          </h2>
          <ol
            style={{
              listStyle: 'none',
              margin: '24px 0 0',
              padding: 0,
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              gap: 20,
            }}
          >
            {[
              [1, t.step1Short, t.step1Desc],
              [2, t.step2Short, t.step2Desc],
              [3, t.step3Short, t.step3Desc],
            ].map(([num, title, desc]) => (
              <li
                key={String(num)}
                style={{
                  background: '#FFFFFF',
                  border: '1px solid var(--line)',
                  borderRadius: 18,
                  padding: 24,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: '50%',
                    background: 'var(--green)',
                    color: '#FFFFFF',
                    fontSize: 15,
                    fontWeight: 700,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flex: 'none',
                  }}
                >
                  {num}
                </span>
                <b style={{ fontSize: 18, fontWeight: 600 }}>{title}</b>
                <span style={{ fontSize: 15, color: 'var(--text-muted)' }}>{desc}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>

      {/* Mobile time wheel sheet for Home quick-search */}
      <SheetDialog
        open={timeSheetOpen}
        onClose={() => setTimeSheetOpen(false)}
        titleId="home-time-sheet-title"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 id="home-time-sheet-title" className="h2" style={{ fontSize: 20 }}>
            {t.openAtLabel}
          </h2>
          <button
            type="button"
            className="btn-text"
            onClick={() => {
              setOpenAt(null);
              setOpenNowActive(false);
              setTimeSheetOpen(false);
            }}
          >
            {t.reset}
          </button>
        </div>
        <div style={{ marginTop: 10 }}>
          <OpenAtWheelPicker
            value={draftOpenAt}
            onChange={setDraftOpenAt}
            openNowActive={openNowActive}
            onToggleOpenNow={setOpenNowActive}
            bordered
          />
        </div>
        <div style={{ marginTop: 18 }}>
          <button
            type="button"
            className="btn-primary"
            onClick={() => {
              setOpenAt(draftOpenAt);
              setTimeSheetOpen(false);
            }}
          >
            {t.apply}
          </button>
        </div>
      </SheetDialog>
    </AppShell>
  );
}
