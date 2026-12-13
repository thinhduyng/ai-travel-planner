import { useState, type FormEvent } from 'react';
import { ApiError, getMe, login, updateProfile } from '../api';
import type { Profile } from '../types';

interface AuthViewProps {
  profile: Profile | null;
  onAuthChange: (profile: Profile | null) => void;
  onSuccessRedirect?: () => void;
}

export function AuthView({ profile, onAuthChange, onSuccessRedirect }: AuthViewProps) {
  const [accountId, setAccountId] = useState('');
  const [password, setPassword] = useState('');
  const [interestsInput, setInterestsInput] = useState((profile?.interests ?? []).join(', '));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function handleLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      await login(accountId.trim(), password);
      const me = await getMe();
      setPassword('');
      setInterestsInput(me.interests.join(', '));
      onAuthChange(me);
      if (onSuccessRedirect) {
        onSuccessRedirect();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setError(`${err.message} (${err.status})`);
      } else {
        setError('Sign-in failed.');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveInterests(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const list = interestsInput
        .split(',')
        .map((s) => s.trim())
        .filter((s) => s.length > 0);
      const updated = await updateProfile(list);
      setInterestsInput(updated.interests.join(', '));
      onAuthChange(updated);
      setStatus('Interests saved.');
    } catch (err) {
      if (err instanceof ApiError) {
        setError(`${err.message} (${err.status})`);
      } else {
        setError('Could not update interests.');
      }
    } finally {
      setBusy(false);
    }
  }

  if (!profile) {
    return (
      <div className="card" style={{ maxWidth: 440, margin: '24px auto' }}>
        <h2>Sign in</h2>
        <p className="muted">
          Use one of the provisioned demonstration accounts. Session uses an HttpOnly{' '}
          <code>__Host-session</code> cookie over same-origin HTTPS.
        </p>
        {error && (
          <div className="alert-red" role="alert">
            {error}
          </div>
        )}
        <form onSubmit={handleLogin}>
          <div className="field" style={{ marginBottom: 12 }}>
            <label htmlFor="login-id">Account ID</label>
            <input
              id="login-id"
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              autoComplete="username"
              required
            />
          </div>
          <div className="field" style={{ marginBottom: 14 }}>
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </div>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="card" style={{ maxWidth: 580 }}>
      <h2>Your Profile</h2>
      <p>
        Signed in as <strong className="mono">{profile.id}</strong>
      </p>
      {error && (
        <div className="alert-red" role="alert">
          {error}
        </div>
      )}
      {status && (
        <div className="alert-ok" role="status">
          {status}
        </div>
      )}
      <form onSubmit={handleSaveInterests}>
        <div className="field" style={{ marginBottom: 12 }}>
          <label htmlFor="profile-interests">
            Interests (comma-separated, up to 10 tags, max 30 chars each)
          </label>
          <input
            id="profile-interests"
            value={interestsInput}
            onChange={(e) => setInterestsInput(e.target.value)}
            placeholder="coffee, history, street_food, art"
          />
        </div>
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? 'Saving...' : 'Save interests'}
        </button>
      </form>
    </div>
  );
}
