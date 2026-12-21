import { useEffect, type ReactNode } from 'react';
import { useApp } from '../context';
import { categoryLabel, formatPlacePrice, getVietnamWeekday, useI18n } from '../i18n';
import { Link } from '../router';
import type { Place } from '../types';
import {
  CategoryIcon,
  IconCheck,
  IconChevronLeft,
  IconChevronRight,
  IconClose,
  IconCompass,
  IconHome,
  IconLock,
  IconMapPin,
  IconUser,
  IconUsers,
  IconWarning,
} from './Icons';

export function TileStrip() {
  return <div className="tile-strip" aria-hidden="true" />;
}

export function BrandLogo({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n();
  return (
    <Link to="/" className="brand-link">
      <span className="brand-badge tile-green-bg">
        <IconMapPin size={compact ? 16 : 20} />
      </span>
      <span className="brand-wordmark">{t.brand}</span>
    </Link>
  );
}

export type NavTab = 'home' | 'explore' | 'groups' | 'feed' | 'companions' | 'reports' | 'account' | 'none';

export function DesktopHeader({ activeTab }: { activeTab: NavTab }) {
  const { me } = useApp();
  const { t, locale } = useI18n();

  return (
    <header className="desktop-header">
      <div className="desktop-header-inner">
        <BrandLogo />
        <nav aria-label={t.navLabel} className="desktop-nav">
          <Link
            to="/explore"
            className="desktop-nav-link"
            aria-current={activeTab === 'explore' ? 'page' : undefined}
          >
            {t.navExplore}
          </Link>
          <Link
            to="/groups"
            className="desktop-nav-link"
            aria-current={activeTab === 'groups' ? 'page' : undefined}
          >
            {t.navGroups}
          </Link>
          <Link
            to="/feed"
            className="desktop-nav-link"
            aria-current={activeTab === 'feed' ? 'page' : undefined}
          >
            {locale === 'vi' ? 'Bài viết' : 'Feed'}
          </Link>
          <Link
            to="/companions"
            className="desktop-nav-link"
            aria-current={activeTab === 'companions' ? 'page' : undefined}
          >
            {locale === 'vi' ? 'Bạn đồng hành' : 'Companions'}
          </Link>
          <Link
            to="/reports"
            className="desktop-nav-link"
            aria-current={activeTab === 'reports' ? 'page' : undefined}
          >
            {locale === 'vi' ? 'Báo lỗi' : 'Reports'}
          </Link>
        </nav>
        {me ? (
          <Link to="/account" className="desktop-user-pill">
            <span className="avatar-circle" style={{ width: 32, height: 32 }}>
              {me.id.slice(0, 1).toUpperCase()}
            </span>
            <span>{me.id}</span>
          </Link>
        ) : (
          <Link
            to="/signin"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              minHeight: 40,
              padding: '0 18px',
              borderRadius: 999,
              border: '1px solid var(--control-border)',
              color: 'var(--text)',
              textDecoration: 'none',
              fontSize: 14,
              fontWeight: 600,
            }}
          >
            {t.signIn}
          </Link>
        )}
      </div>
    </header>
  );
}

export function DesktopFooter() {
  const { t } = useI18n();
  return (
    <footer className="desktop-footer">
      <div className="desktop-footer-inner">
        <span>
          {t.mapAttribution}{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
            OpenStreetMap
          </a>{' '}
          ·{' '}
          <a href="https://openfreemap.org/" target="_blank" rel="noreferrer">
            OpenFreeMap
          </a>
        </span>
        <span>
          {t.imageSource}{' '}
          <a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">
            Wikimedia Commons
          </a>
        </span>
        <span>
          {t.weatherData}{' '}
          <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
            Open-Meteo
          </a>{' '}
          (CC BY 4.0)
        </span>
      </div>
    </footer>
  );
}

export function BottomTabBar({ activeTab }: { activeTab: NavTab }) {
  const { t } = useI18n();
  return (
    <nav aria-label={t.navLabel} className="bottom-tabs">
      <Link
        to="/"
        className="bottom-tab"
        aria-current={activeTab === 'home' ? 'page' : undefined}
      >
        <IconHome size={20} />
        {t.navHome}
      </Link>
      <Link
        to="/explore"
        className="bottom-tab"
        aria-current={activeTab === 'explore' ? 'page' : undefined}
      >
        <IconCompass size={20} />
        {t.navExplore}
      </Link>
      <Link
        to="/groups"
        className="bottom-tab"
        aria-current={activeTab === 'groups' ? 'page' : undefined}
      >
        <IconUsers size={20} />
        {t.navGroups}
      </Link>
      <Link
        to="/account"
        className="bottom-tab"
        aria-current={activeTab === 'account' ? 'page' : undefined}
      >
        <IconUser size={20} />
        {t.navAccount}
      </Link>
    </nav>
  );
}

export function AppShell({
  activeTab,
  showBottomTabs = true,
  showDesktopFooter = true,
  children,
}: {
  activeTab: NavTab;
  showBottomTabs?: boolean;
  showDesktopFooter?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="app-shell">
      <TileStrip />
      <DesktopHeader activeTab={activeTab} />
      <div className={`page-main ${showBottomTabs ? 'has-bottom-tabs' : ''}`}>{children}</div>
      {showDesktopFooter && <DesktopFooter />}
      {showBottomTabs && activeTab !== 'none' && <BottomTabBar activeTab={activeTab} />}
    </div>
  );
}

export function StepHeader({
  step,
  contextLabel,
  backTo,
  isClose = false,
  onBack,
}: {
  step: 1 | 2 | 3;
  contextLabel: string;
  backTo?: string;
  isClose?: boolean;
  onBack?: () => void;
}) {
  const { t } = useI18n();
  const stepLabel = step === 1 ? t.step1Label : step === 2 ? t.step2Label : t.step3Label;

  return (
    <div className="mobile-only">
      <header className="step-header">
        {onBack ? (
          <button
            type="button"
            className="icon-btn"
            aria-label={isClose ? t.close : t.back}
            onClick={onBack}
          >
            {isClose ? <IconClose size={20} /> : <IconChevronLeft size={20} />}
          </button>
        ) : (
          <Link
            to={backTo || '/groups'}
            className="icon-btn"
            aria-label={isClose ? t.close : t.back}
          >
            {isClose ? <IconClose size={20} /> : <IconChevronLeft size={20} />}
          </Link>
        )}
        <span style={{ flex: 1, textAlign: 'center', fontSize: 14, color: 'var(--text-muted)' }}>
          {contextLabel}
        </span>
        <span style={{ width: 44 }} />
      </header>
      <div role="group" aria-label={t.planningProgress} style={{ padding: '6px 20px 0' }}>
        <div className="stepper-bars">
          <span className={`stepper-bar ${step >= 1 ? 'stepper-bar-done' : ''}`} />
          <span className={`stepper-bar ${step >= 2 ? 'stepper-bar-done' : ''}`} />
          <span className={`stepper-bar ${step >= 3 ? 'stepper-bar-done' : ''}`} />
        </div>
        <p style={{ margin: '8px 0 0', fontSize: 12, fontWeight: 600, color: 'var(--green)' }}>
          {stepLabel}
        </p>
      </div>
    </div>
  );
}

export function DesktopStepHeader({
  step,
  metaLine,
  title,
  backTo,
  backLabel,
  privacyText,
}: {
  step: 1 | 2 | 3;
  metaLine: string;
  title: string;
  backTo: string;
  backLabel: string;
  privacyText: string;
}) {
  const { t } = useI18n();
  const renderStep = (n: 1 | 2 | 3, label: string) => {
    const done = step > n;
    const current = step === n;
    return (
      <span
        aria-current={current ? 'step' : undefined}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 5,
          color: current || done ? 'var(--green)' : 'var(--text-muted)',
          fontWeight: current ? 700 : 400,
        }}
      >
        {done && <IconCheck size={15} />}
        {label}
      </span>
    );
  };

  return (
    <div className="desktop-only" style={{ marginBottom: 24 }}>
      <p style={{ margin: 0, fontSize: 14, color: 'var(--text-muted)' }}>
        <Link to={backTo} style={{ color: 'var(--text-muted)', textDecoration: 'none' }}>
          {backLabel}
        </Link>
        {' / '}
        <span>{metaLine}</span>
      </p>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-end',
          gap: 12,
          marginTop: 14,
        }}
      >
        <h1 className="h1" style={{ fontSize: 40 }}>
          {title}
        </h1>
        <PrivacyNote text={privacyText} />
      </div>
      <div
        role="group"
        aria-label={t.planningProgress}
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '6px 22px',
          alignItems: 'center',
          marginTop: 14,
          fontSize: 14,
        }}
      >
        {renderStep(1, t.step1Label)}
        {renderStep(2, t.step2Label)}
        {renderStep(3, t.step3Label)}
      </div>
    </div>
  );
}

export function WarningBlock({ message, prefix }: { message: string; prefix?: string }) {
  const { t } = useI18n();
  return (
    <div role="alert" className="warning-block">
      <IconWarning size={18} style={{ marginTop: 1 }} />
      <span>
        <b>{prefix ?? t.warningPrefix}</b> {message}
      </span>
    </div>
  );
}

export function PrivacyNote({ text }: { text: string }) {
  return (
    <p className="lock-note">
      <IconLock size={14} />
      <span>{text}</span>
    </p>
  );
}

export function isPlaceOpenNow(place: Place): boolean | null {
  const today = getVietnamWeekday();
  const periods = place.opening_hours?.[today];
  if (!periods) return null;
  if (periods.length === 0) return false;
  const now = new Date();
  const vn = new Date(now.getTime() + 7 * 60 * 60 * 1000);
  const mins = vn.getUTCHours() * 60 + vn.getUTCMinutes();
  for (const [openStr, closeStr] of periods) {
    const [oh, om] = openStr.split(':').map(Number);
    const [ch, cm] = closeStr.split(':').map(Number);
    if (!Number.isFinite(oh) || !Number.isFinite(ch)) continue;
    const oMin = oh * 60 + (om || 0);
    const cMin = ch * 60 + (cm || 0);
    if (cMin >= oMin) {
      if (mins >= oMin && mins <= cMin) return true;
    } else {
      // Overnight period e.g. 18:00-02:00
      if (mins >= oMin || mins <= cMin) return true;
    }
  }
  return false;
}

export function PlaceRow({
  place,
  to,
  numberBadge,
  active,
  onHover,
}: {
  place: Place;
  to: string;
  numberBadge?: number;
  active?: boolean;
  onHover?: () => void;
}) {
  const { locale } = useI18n();
  const cat = categoryLabel(place.category, place.category_vi, locale);
  const price = formatPlacePrice(place, locale);
  const title = locale === 'en' && place.name_en ? place.name_en : place.name;

  return (
    <Link
      to={to}
      className={`list-row ${active ? 'list-row--active' : ''}`}
      onMouseEnter={onHover}
      onFocus={onHover}
    >
      {numberBadge !== undefined ? (
        <span className={`num-badge ${active ? 'num-badge-active' : ''}`}>{numberBadge}</span>
      ) : (
        <span className="icon-circle">
          <CategoryIcon category={place.category} size={18} />
        </span>
      )}
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: 'block', fontSize: 16, fontWeight: 600 }}>{title}</span>
        <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: 'var(--text-muted)' }}>
          {cat} · {place.district} · {price}
        </span>
      </span>
      <IconChevronRight size={18} style={{ color: 'var(--text-faint)' }} />
    </Link>
  );
}

export function SheetDialog({
  open,
  onClose,
  titleId,
  children,
}: {
  open: boolean;
  onClose: () => void;
  titleId: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      className="sheet-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section role="dialog" aria-modal="true" aria-labelledby={titleId} className="sheet-panel">
        <div className="sheet-handle" aria-hidden="true" />
        {children}
      </section>
    </div>
  );
}

export function SkeletonList({ count = 6 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-live="polite">
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '14px 0',
            borderBottom: '1px solid var(--line)',
          }}
        >
          <div className="skeleton" style={{ width: 36, height: 36, borderRadius: '50%' }} />
          <div style={{ flex: 1 }}>
            <div className="skeleton" style={{ width: '58%', height: 16 }} />
            <div className="skeleton" style={{ width: '40%', height: 12, marginTop: 8 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ErrorNotice({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="info-banner" role="alert" style={{ flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
        <IconWarning size={18} style={{ color: 'var(--ochre-icon)', marginTop: 1 }} />
        <span>{message}</span>
      </div>
      {onRetry && (
        <div>
          <button
            type="button"
            className="btn-outline"
            style={{ width: 'auto', minHeight: 40, padding: '0 16px' }}
            onClick={onRetry}
          >
            {t.retryBtn}
          </button>
        </div>
      )}
    </div>
  );
}
