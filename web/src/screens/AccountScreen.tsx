import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, searchPlaces, listVisitMap, listWantToGo, updateProfile, visitMapMarkers, type WantToGo } from '../api';
import { IconCheckCircle, IconChevronRight } from '../components/Icons';
import { AppShell, BrandLogo, ErrorNotice } from '../components/Layout';
import { OsmMap } from '../components/OsmMap';
import { SignInForm } from '../components/SignInForm';
import { useApp } from '../context';
import { interestLabel, PRESET_INTERESTS, useI18n } from '../i18n';
import { Link, useRouter } from '../router';
import type { Place } from '../types';

function unicodeLength(s: string): number {
  return [...s].length;
}

export function AccountScreen({ standaloneSignIn = false }: { standaloneSignIn?: boolean }) {
  const { me, authLoading, setMe, signOut, handleUnauthorized } = useApp();
  const { t, locale, setLocale, toggleLocale } = useI18n();
  const { location, navigate } = useRouter();

  const [interests, setInterests] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState('');
  const [showAllPresets, setShowAllPresets] = useState(false);
  const [saving, setSaving] = useState(false);
  const [visitPoints, setVisitPoints] = useState<ReturnType<typeof visitMapMarkers>>([]);
  const [visitMapLoading, setVisitMapLoading] = useState(false);
  const [visitMapError, setVisitMapError] = useState<string | null>(null);
  const [wantToGoItems, setWantToGoItems] = useState<WantToGo[]>([]);
  const [placesById, setPlacesById] = useState<Record<string, Place>>({});
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (me) {
      setInterests(me.interests ?? []);
      setVisitMapLoading(true);
      setVisitMapError(null);
      void Promise.all([listVisitMap(), listWantToGo(), searchPlaces({})])
        .then(([visitResponse, wantResponse, placesResponse]) => {
          setVisitPoints(visitMapMarkers(visitResponse));
          setWantToGoItems(wantResponse.want_to_go ?? []);
          const byId: Record<string, Place> = {};
          for (const p of placesResponse.places ?? []) {
            byId[p.id] = p;
          }
          setPlacesById(byId);
        })
        .catch(() => setVisitMapError(t.activityError))
        .finally(() => setVisitMapLoading(false));
    } else {
      setVisitPoints([]);
      setWantToGoItems([]);
      setVisitMapError(null);
    }
  }, [me, t.activityError]);

  const nextUrl = new URLSearchParams(location.search).get('next') || '/account';

  useEffect(() => {
    if (standaloneSignIn && me && !authLoading) {
      navigate(nextUrl, { replace: true });
    }
  }, [standaloneSignIn, me, authLoading, navigate, nextUrl]);

  // Standalone Sign-in (/signin): mobile single-column, desktop overlapping white card on tile band (D4 style)
  if (standaloneSignIn) {
    return (
      <AppShell activeTab="none" showBottomTabs={false}>
        <div className="mobile-only page-narrow" style={{ paddingBottom: 40 }}>
          <div style={{ padding: '16px 20px 0' }}>
            <BrandLogo compact />
          </div>
          <section style={{ padding: '36px 20px 0' }}>
            <h1 className="h1">{t.signInTitle}</h1>
            <p style={{ margin: '10px 0 24px', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
              {t.signInSubtitle}
            </p>
            <SignInForm onSuccess={() => navigate(nextUrl, { replace: true })} />
          </section>
        </div>

        <div className="desktop-only">
          <div className="tile-band" aria-hidden="true" style={{ height: 180 }} />
          <main style={{ maxWidth: 480, margin: '-120px auto 0', padding: '0 20px 64px', position: 'relative' }}>
            <section className="tile-overlap-card">
              <h1 className="font-display" style={{ margin: 0, fontSize: 30, lineHeight: 1.2 }}>
                {t.signInTitle}
              </h1>
              <p style={{ margin: '10px 0 24px', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
                {t.signInSubtitle}
              </p>
              <SignInForm onSuccess={() => navigate(nextUrl, { replace: true })} />
            </section>
          </main>
        </div>
      </AppShell>
    );
  }

  const hasInterest = (val: string) =>
    interests.some((x) => x.toLowerCase() === val.trim().toLowerCase());

  const togglePreset = (key: string) => {
    setError(null);
    setFeedback(null);
    if (hasInterest(key)) {
      setInterests((prev) => prev.filter((x) => x.toLowerCase() !== key.toLowerCase()));
      return;
    }
    if (interests.length >= 10) {
      setError(t.interestMaxError);
      return;
    }
    setInterests((prev) => [...prev, key]);
  };

  const removeCustom = (val: string) => {
    setError(null);
    setFeedback(null);
    setInterests((prev) => prev.filter((x) => x.toLowerCase() !== val.toLowerCase()));
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);

    let nextInterests = [...interests];
    const extra = customInput.trim();
    if (extra.length > 0) {
      const len = unicodeLength(extra);
      if (len < 1 || len > 30) {
        setError(t.interestLenError);
        return;
      }
      if (nextInterests.some((x) => x.toLowerCase() === extra.toLowerCase())) {
        setError(t.interestDupError);
        return;
      }
      if (nextInterests.length >= 10) {
        setError(t.interestMaxError);
        return;
      }
      nextInterests = [...nextInterests, extra];
    }

    setSaving(true);
    try {
      const updated = await updateProfile(nextInterests);
      setMe(updated);
      setInterests(updated.interests ?? []);
      setCustomInput('');
      setFeedback(t.savedChanges);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else if (err instanceof ApiError && err.status === 400) {
        setError(t.interestLenError);
      } else {
        setError(t.errServiceUnavailable);
      }
    } finally {
      setSaving(false);
    }
  };

  const presetKeys = new Set(PRESET_INTERESTS.map((p) => p.key.toLowerCase()));
  const customInterests = interests.filter((x) => !presetKeys.has(x.toLowerCase()));
  const mobilePresets = showAllPresets ? PRESET_INTERESTS : PRESET_INTERESTS.slice(0, 9);

  const renderWantToGoList = () => (
    <section aria-labelledby="want-to-go-title">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 10 }}>
        <h2 id="want-to-go-title" className="h2">
          {locale === 'vi' ? 'Danh sách muốn đi' : 'Want-to-go list'}
        </h2>
        <span className="tabular" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {wantToGoItems.length}
        </span>
      </div>
      {wantToGoItems.length === 0 ? (
        <p style={{ margin: 0, color: 'var(--text-muted)' }}>
          {locale === 'vi'
            ? 'Chưa có địa điểm nào trong danh sách muốn đi.'
            : 'No places saved to your want-to-go list yet.'}
        </p>
      ) : (
        <div style={{ display: 'grid', gap: 8 }}>
          {wantToGoItems.map((item) => {
            const place = placesById[item.place_id];
            const name = place
              ? locale === 'en' && place.name_en
                ? place.name_en
                : place.name
              : item.place_id;
            return (
              <Link
                key={item.id}
                to={`/places/${encodeURIComponent(item.place_id)}`}
                className="list-row"
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <span style={{ flex: 1, minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 600 }}>{name}</span>
                  {place && (
                    <span style={{ display: 'block', fontSize: 13, color: 'var(--text-muted)' }}>
                      {place.district} · {place.address}
                    </span>
                  )}
                </span>
                <IconChevronRight size={18} style={{ color: 'var(--text-faint)' }} />
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );

  const renderVisitMap = () => (
    <section aria-labelledby="visit-map-title">
      <h2 id="visit-map-title" className="h2">{t.visitedPlacesTitle}</h2>
      {visitMapLoading && <p style={{ color: 'var(--text-muted)' }}>{t.visitMapLoading}</p>}
      {visitMapError && <p role="alert" style={{ color: 'var(--danger)' }}>{visitMapError}</p>}
      {!visitMapLoading && !visitMapError && visitPoints.length === 0 && (
        <p style={{ color: 'var(--text-muted)' }}>{t.visitMapEmpty}</p>
      )}
      {visitPoints.length > 0 && (
        <OsmMap
          markers={visitPoints}
          height={300}
          ariaLabel={t.visitedPlacesTitle}
        />
      )}
    </section>
  );

  const renderLanguageRow = () => (
    <button
      type="button"
      onClick={toggleLocale}
      style={{
        width: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '15px 0',
        border: 0,
        borderTop: '1px solid var(--line)',
        borderBottom: '1px solid var(--line)',
        background: 'transparent',
        fontSize: 15,
        color: 'var(--text)',
      }}
    >
      <span>{t.displayLanguage}</span>
      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--text-muted)' }}>
        {locale === 'vi' ? t.langVi : t.langEn}
        <IconChevronRight size={18} />
      </span>
    </button>
  );

  const renderCredits = () => (
    <p style={{ margin: 0, fontSize: 12, lineHeight: 1.6, color: 'var(--text-muted)' }}>
      {t.dataSourceLabel}{' '}
      <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">
        OpenStreetMap
      </a>
      {' · '}
      <a href="https://commons.wikimedia.org/" target="_blank" rel="noreferrer">
        Wikimedia Commons
      </a>
      {' · '}
      <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">
        Open-Meteo
      </a>{' '}
      (CC BY 4.0)
    </p>
  );

  const renderInterestsSection = (expandAll: boolean) => (
    <section>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h2 className="h2">{t.personalInterests}</h2>
        <span className="tabular" style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {interests.length}/10
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 }}>
        {customInterests.map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed="true"
            className="chip chip-active"
            style={{ minHeight: 38 }}
            onClick={() => removeCustom(item)}
          >
            {item}
          </button>
        ))}

        {(expandAll ? PRESET_INTERESTS : mobilePresets).map((preset) => {
          const active = hasInterest(preset.key);
          return (
            <button
              key={preset.key}
              type="button"
              aria-pressed={active}
              className={`chip ${active ? 'chip-active' : ''}`}
              style={{ minHeight: 38 }}
              onClick={() => togglePreset(preset.key)}
            >
              {interestLabel(preset.key, locale)}
            </button>
          );
        })}

        {!expandAll && !showAllPresets && (
          <button
            type="button"
            className="chip"
            style={{ minHeight: 38 }}
            onClick={() => setShowAllPresets(true)}
          >
            {t.seeMore}
          </button>
        )}
      </div>

      <form onSubmit={(e) => void handleSave(e)} style={{ marginTop: 18 }}>
        <div style={{ display: 'flex', gap: 8 }}>
          <label style={{ flex: 1, minWidth: 0 }}>
            <span className="sr-only">{t.otherInterestPlaceholder}</span>
            <input
              type="text"
              maxLength={30}
              placeholder={t.otherInterestPlaceholder}
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              style={{
                width: '100%',
                minHeight: 46,
                border: '1px solid var(--control-border)',
                borderRadius: 12,
                padding: '0 14px',
                fontSize: 16,
                background: '#FFFFFF',
              }}
            />
          </label>
          <button
            type="submit"
            className="btn-primary btn-primary-sm"
            style={{ minHeight: 46, padding: '0 20px', fontSize: 15, whiteSpace: 'nowrap' }}
            disabled={saving}
          >
            {t.saveChanges}
          </button>
        </div>

        {error && (
          <div style={{ marginTop: 12 }}>
            <ErrorNotice message={error} />
          </div>
        )}

        {feedback && (
          <p role="status" className="status-banner" style={{ margin: '12px 0 0' }}>
            <IconCheckCircle size={18} style={{ marginTop: 1 }} />
            <span>{feedback}</span>
          </p>
        )}
      </form>
    </section>
  );

  return (
    <AppShell activeTab="account">
      {/* ==================== MOBILE LAYOUT (M3) ==================== */}
      <div className="mobile-only page-narrow" style={{ paddingBottom: 28 }}>
        <header style={{ padding: '20px 20px 8px' }}>
          <h1 className="h1">{t.accountTitle}</h1>
        </header>

        {authLoading ? (
          <div style={{ padding: '16px 20px' }}>
            <div className="skeleton" style={{ height: 48, borderRadius: 12 }} />
            <div className="skeleton" style={{ height: 120, marginTop: 20, borderRadius: 12 }} />
          </div>
        ) : !me ? (
          <section style={{ padding: '12px 20px 0' }}>
            <p style={{ margin: '0 0 20px', fontSize: 15, color: 'var(--text-muted)' }}>
              {t.signInSubtitle}
            </p>
            <SignInForm />
          </section>
        ) : (
          <>
            <section
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 20px 18px',
                borderBottom: '1px solid var(--line)',
              }}
            >
              <span className="avatar-circle avatar-circle-lg">
                {me.id.slice(0, 1).toUpperCase()}
              </span>
              <span style={{ flex: 1, fontSize: 16, fontWeight: 600 }}>
                {me.id}{' '}
                {me.role && (
                  <span className="kind-tag" style={{ marginLeft: 6, textTransform: 'uppercase' }}>
                    {me.role}
                  </span>
                )}
              </span>
              <button type="button" className="btn-text" onClick={() => void signOut()}>
                {t.signOut}
              </button>
            </section>
            <div style={{ padding: '22px 20px 0' }}>{renderInterestsSection(false)}</div>
            <div style={{ padding: '22px 20px 0' }}>{renderWantToGoList()}</div>
            <div style={{ padding: '22px 20px 0' }}>{renderVisitMap()}</div>
          </>
        )}

        <section style={{ padding: '26px 20px 0' }}>{renderLanguageRow()}</section>
        <div style={{ padding: '18px 20px 0' }}>{renderCredits()}</div>
      </div>

      {/* ==================== DESKTOP LAYOUT (D3 v3 DesktopAccount) ==================== */}
      <main className="desktop-only" style={{ maxWidth: 820, margin: '0 auto', padding: '28px 32px 56px' }}>
        <h1 className="font-display" style={{ margin: 0, fontSize: 40 }}>
          {t.accountTitle}
        </h1>

        {authLoading ? (
          <div className="skeleton" style={{ height: 180, marginTop: 24, borderRadius: 20 }} />
        ) : !me ? (
          <section className="v3-card" style={{ marginTop: 24, maxWidth: 480 }}>
            <h2 className="h2">{t.signInTitle}</h2>
            <p style={{ margin: '8px 0 20px', fontSize: 14, color: 'var(--text-muted)' }}>
              {t.signInSubtitle}
            </p>
            <SignInForm />
          </section>
        ) : (
          <>
            <section
              className="v3-card"
              style={{ marginTop: 24, display: 'flex', alignItems: 'center', gap: 14 }}
            >
              <span className="avatar-circle" style={{ width: 48, height: 48, fontSize: 18 }}>
                {me.id.slice(0, 1).toUpperCase()}
              </span>
              <span style={{ flex: 1, fontSize: 18, fontWeight: 600 }}>
                {me.id}{' '}
                {me.role && (
                  <span className="kind-tag" style={{ marginLeft: 8, textTransform: 'uppercase' }}>
                    {me.role}
                  </span>
                )}
              </span>
              <button
                type="button"
                className="btn-outline"
                style={{ width: 'auto', minHeight: 46, padding: '0 18px' }}
                onClick={() => void signOut()}
              >
                {t.signOut}
              </button>
            </section>

            <section className="v3-card" style={{ marginTop: 20 }}>
              {renderInterestsSection(true)}
            </section>
            <section className="v3-card" style={{ marginTop: 20 }}>
              {renderWantToGoList()}
            </section>
            <section className="v3-card" style={{ marginTop: 20 }}>
              {renderVisitMap()}
            </section>
          </>
        )}

        <section
          className="v3-card"
          style={{ marginTop: 20, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
        >
          <span style={{ fontSize: 16, fontWeight: 600 }}>{t.displayLanguage}</span>
          <select
            aria-label={t.displayLanguage}
            value={locale}
            onChange={(e) => setLocale(e.target.value === 'en' ? 'en' : 'vi')}
            style={{
              minHeight: 44,
              border: '1px solid var(--control-border)',
              borderRadius: 12,
              padding: '0 12px',
              fontSize: 15,
              background: '#FFFFFF',
            }}
          >
            <option value="vi">{t.langVi}</option>
            <option value="en">{t.langEn}</option>
          </select>
        </section>

        <div style={{ margin: '22px 4px 0' }}>{renderCredits()}</div>
      </main>
    </AppShell>
  );
}
