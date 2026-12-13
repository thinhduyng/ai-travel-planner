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
  const [token] = useState<string>(() => {
    const raw = window.location.hash.replace(/^#/, '').trim();
    return raw;
  });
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

  return (
    <AppShell activeTab="none" showBottomTabs={false}>
      <div className="page-narrow" style={{ paddingBottom: 40 }}>
        <div className="mobile-only" style={{ padding: '16px 20px 0' }}>
          <BrandLogo compact />
        </div>

        {!token ? (
          <section style={{ padding: '36px 20px 0' }}>
            <h1 className="h1">{t.inviteMissingTitle}</h1>
            <p style={{ margin: '10px 0 24px', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
              {t.inviteMissingDesc}
            </p>
            <Link to="/" className="btn-outline">
              {t.backHome}
            </Link>
          </section>
        ) : (
          <>
            <section style={{ padding: '36px 20px 0' }}>
              <h1 className="h1">{t.joinTitle}</h1>
              <p style={{ margin: '10px 0 0', fontSize: 15, lineHeight: 1.5, color: 'var(--text-muted)' }}>
                {t.joinSubtitle}
              </p>
            </section>

            {error && (
              <div style={{ padding: '18px 20px 0' }}>
                <ErrorNotice message={error} />
              </div>
            )}

            {authLoading ? (
              <div style={{ padding: '24px 20px 0' }}>
                <div className="skeleton" style={{ height: 140, borderRadius: 12 }} />
              </div>
            ) : !me ? (
              <>
                <div style={{ padding: '28px 20px 0' }}>
                  <SignInForm />
                </div>
                <div
                  style={{
                    margin: '24px 20px 0',
                    paddingTop: 24,
                    borderTop: '1px solid var(--line)',
                  }}
                >
                  <button
                    type="button"
                    className="btn-primary"
                    disabled
                    aria-disabled="true"
                  >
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
              <div style={{ padding: '28px 20px 0' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 14px',
                    borderRadius: 14,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--line-card)',
                    marginBottom: 20,
                  }}
                >
                  <span className="avatar-circle avatar-circle-lg">
                    {me.id.slice(0, 1).toUpperCase()}
                  </span>
                  <span style={{ flex: 1, fontSize: 14 }}>
                    {t.signedInAs(me.id)}
                  </span>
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

            <div style={{ padding: '28px 20px 0' }}>
              <PrivacyNote text={t.inviteNotSavedNote} />
            </div>
          </>
        )}
      </div>
    </AppShell>
  );
}
