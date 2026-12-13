import { useEffect, useState, type FormEvent } from 'react';
import { ApiError, updateProfile } from '../api';
import { IconCheckCircle, IconChevronRight } from '../components/Icons';
import { AppShell, BrandLogo, ErrorNotice } from '../components/Layout';
import { SignInForm } from '../components/SignInForm';
import { useApp } from '../context';
import { interestLabel, PRESET_INTERESTS, useI18n } from '../i18n';
import { useRouter } from '../router';

function unicodeLength(s: string): number {
  return [...s].length;
}

export function AccountScreen({ standaloneSignIn = false }: { standaloneSignIn?: boolean }) {
  const { me, authLoading, setMe, signOut, handleUnauthorized } = useApp();
  const { t, locale, toggleLocale } = useI18n();
  const { location, navigate } = useRouter();

  const [interests, setInterests] = useState<string[]>([]);
  const [customInput, setCustomInput] = useState('');
  const [showAllPresets, setShowAllPresets] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (me) {
      setInterests(me.interests ?? []);
    }
  }, [me]);

  const nextUrl = new URLSearchParams(location.search).get('next') || '/account';

  // If user is already signed in and visits /signin, redirect to nextUrl
  useEffect(() => {
    if (standaloneSignIn && me && !authLoading) {
      navigate(nextUrl, { replace: true });
    }
  }, [standaloneSignIn, me, authLoading, navigate, nextUrl]);

  if (standaloneSignIn) {
    return (
      <AppShell activeTab="none" showBottomTabs={false}>
        <div className="page-narrow" style={{ paddingBottom: 40 }}>
          <div className="mobile-only" style={{ padding: '16px 20px 0' }}>
            <BrandLogo compact />
          </div>
          <section style={{ padding: '36px 20px 0' }}>
            <h1 className="h1">{t.signInTitle}</h1>
            <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
              {t.signInSubtitle}
            </p>
          </section>
          <div style={{ padding: '28px 20px 0' }}>
            <SignInForm onSuccess={() => navigate(nextUrl, { replace: true })} />
          </div>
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

  const visiblePresets = showAllPresets ? PRESET_INTERESTS : PRESET_INTERESTS.slice(0, 9);
  const presetKeys = new Set(PRESET_INTERESTS.map((p) => p.key.toLowerCase()));
  const customInterests = interests.filter((x) => !presetKeys.has(x.toLowerCase()));

  return (
    <AppShell activeTab="account">
      <div className="page-narrow" style={{ paddingBottom: 28 }}>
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
            {/* User header row */}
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
              <span style={{ flex: 1, fontSize: 16, fontWeight: 600 }}>{me.id}</span>
              <button
                type="button"
                className="btn-text"
                onClick={() => void signOut()}
              >
                {t.signOut}
              </button>
            </section>

            {/* Personal interests */}
            <section style={{ padding: '22px 20px 0' }}>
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

                {visiblePresets.map((preset) => {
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

                {!showAllPresets && (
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

              <form onSubmit={(e) => void handleSave(e)} style={{ marginTop: 16 }}>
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
                    style={{ minHeight: 46, padding: '0 18px', fontSize: 15, whiteSpace: 'nowrap' }}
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
          </>
        )}

        {/* Language switcher */}
        <section style={{ padding: '26px 20px 0' }}>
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
        </section>

        {/* Required attribution credits */}
        <p style={{ margin: '18px 20px 0', fontSize: 12, lineHeight: 1.6, color: 'var(--text-muted)' }}>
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
      </div>
    </AppShell>
  );
}
