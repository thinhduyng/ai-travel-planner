import { useState } from 'react';
import { ApiError, joinInvite } from '../api';
import { rememberGroup } from '../storage';
import type { Profile } from '../types';

interface InviteViewProps {
  token: string;
  profile: Profile | null;
  onNavigate: (path: string) => void;
  onUnauthorized: () => void;
}

export function InviteView({ token, profile, onNavigate, onUnauthorized }: InviteViewProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!profile) {
    return (
      <section className="sheet" style={{ maxWidth: 460 }}>
        <p className="section-label">group invitation</p>
        <h1>Sign in to Join</h1>
        <p className="muted">You must sign in before redeeming this invitation.</p>
        <button type="button" className="btn-primary" onClick={() => onNavigate('/login')}>
          Sign in
        </button>
      </section>
    );
  }

  async function handleJoin() {
    setError(null);
    setBusy(true);
    try {
      const res = await joinInvite(token);
      rememberGroup(res.group_id);
      onNavigate(`/groups/${res.group_id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(
        err instanceof ApiError
          ? `${err.message} (${err.status})`
          : 'Invite could not be redeemed.',
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="sheet" style={{ maxWidth: 460 }}>
      <p className="section-label">group invitation</p>
      <h1>Join Travel Group</h1>
      <p>
        Signed in as <strong className="mono">{profile.id}</strong>. Click below to accept this
        single-use invitation.
      </p>
      {error && (
        <div className="alert-red" role="alert">
          {error}
        </div>
      )}
      <button type="button" className="btn-primary" onClick={handleJoin} disabled={busy}>
        {busy ? 'Joining...' : 'Join group'}
      </button>
    </section>
  );
}
