import { useEffect, useState } from 'react';
import { ApiError, joinInvite } from '../api';
import { AppShell, BrandLogo, ErrorNotice, PrivacyNote } from '../components/Layout';
import { SignInForm } from '../components/SignInForm';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { Link, useRouter } from '../router';
import { rememberGroup } from '../storage';

export function JoinScreen() {
  const { me, authLoading, signOut, handleUnauthorized } = useApp();
  const { t } = useI18n();
  const { navigate } = useRouter();

  // Read token from URL fragment ONLY into React state — never log or persist it.
  const [token] = useState<string>(() => window.location.hash.replace(/^#/, '').trim());
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Immediately strip fragment from browser address bar on mount.
  useEffect(() => {
    if (window.location.hash) {
      window.history.replaceState(null, '', '/join');
    }
  }, []);

  const handleJoin = async () => {
    if (!token || !me || joining) return;
    setJoining(true);
    setError(null);
    try {
      const res = await joinInvite(token);
      rememberGroup(res.group_id);
      navigate(`/groups/${encodeURIComponent(res.group_id)}`, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
          setError(t.errUnauthorized);
        } else if (err.status === 400 || err.status === 404) {
          setError(t.inviteInvalidError);
        } else if (err.status === 403) {
          setError(t.errForbidden);
        } else {
          setError(t.errServiceUnavailable);
        }
      } else {
        setError(t.errGeneric);
      }
    } finally {
      setJoining(false);
    }
  };

  const renderMainBody = () => {
    if (!token) {
      return (
        <div>
          <h1 className="h1">{t.inviteMissingTitle}</h1>
          <p style={{ margin: '10px 0 24px', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
            {t.inviteMissingDesc}
          </p>
          <Link to="/" className="btn-outline">
            {t.backHome}
          </Link>
        </div>
      );
    }

    return (
      <div>
        <h1 className="h1">{t.joinTitle}</h1>
        <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
          {t.joinSubtitle}
        </p>

        {error && (
          <div style={{ marginTop: 18 }}>
            <ErrorNotice message={error} />
          </div>
        )}

        {authLoading ? (
          <div style={{ marginTop: 24 }}>
            <div className="skeleton" style={{ height: 140, borderRadius: 12 }} />
          </div>
        ) : !me ? (
          <>
            <div style={{ marginTop: 24 }}>
              <SignInForm />
            </div>
            <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid var(--line)' }}>
              <button type="button" className="btn-primary" disabled aria-disabled="true">
                {t.joinGroupBtn}
              </button>
              <p
                style={{
                  margin: '8px 0 0',
                  textAlign: 'center',
                  fontSize: 13,
                  color: 'var(--text-muted)',
                }}
              >
                {t.signInToJoinHint}
              </p>
            </div>
          </>
        ) : (
          <div style={{ marginTop: 24 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                padding: '12px 14px',
                borderRadius: 14,
                background: 'var(--bg-page)',
                border: '1px solid var(--line-card)',
                marginBottom: 20,
              }}
            >
              <span className="avatar-circle avatar-circle-lg">
                {me.id.slice(0, 1).toUpperCase()}
              </span>
              <span style={{ flex: 1, fontSize: 14 }}>{t.signedInAs(me.id)}</span>
              <button
                type="button"
                className="btn-text"
                style={{ fontSize: 13 }}
                onClick={() => void signOut()}
              >
                {t.switchAccount}
              </button>
            </div>

            <button
              type="button"
              className="btn-primary"
              disabled={joining}
              onClick={() => void handleJoin()}
            >
              {joining ? t.joiningGroup : t.joinGroupBtn}
            </button>
          </div>
        )}

        <div style={{ marginTop: 24 }}>
          <PrivacyNote text={t.inviteNotSavedNote} />
        </div>
      </div>
    );
  };

  return (
    <AppShell activeTab="none" showBottomTabs={false}>
      <div className="mobile-only" style={{ padding: '16px 20px 0' }}>
        <BrandLogo compact />
      </div>

      <div className="auth-split-shell">
        <div className="auth-split-aside tile-band">
          <div className="surface-card" style={{ background: 'var(--bg-page)' }}>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>{t.cityName}</p>
            <h2 className="font-display" style={{ margin: '8px 0 0', fontSize: 28, lineHeight: 1.2 }}>
              {t.heroTitle}
            </h2>
            <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: 'var(--text-muted)' }}>
              {t.heroSubtitleDesktop}
            </p>
          </div>
          <div style={{ background: 'rgba(250,245,234,0.92)', padding: '10px 14px', borderRadius: 10 }}>
            <PrivacyNote text={t.inviteNotSavedNote} />
          </div>
        </div>
        <div className="auth-split-main">
          {renderMainBody()}
        </div>
      </div>
    </AppShell>
  );
}
