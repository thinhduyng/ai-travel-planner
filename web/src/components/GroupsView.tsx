import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  createGroup,
  createInvite,
  getGroup,
  updateGroupCap,
  updatePersonalCap,
} from '../api';
import { formatVnd, loadRecentGroups, loadSavedPlans, rememberGroup } from '../storage';
import type { Group, Invitation, Profile } from '../types';

interface GroupsViewProps {
  profile: Profile | null;
  selectedGroupId: string | null;
  onNavigate: (path: string) => void;
  onUnauthorized: () => void;
}

export function GroupsView({
  profile,
  selectedGroupId,
  onNavigate,
  onUnauthorized,
}: GroupsViewProps) {
  const [recentIds, setRecentIds] = useState<string[]>(() => loadRecentGroups());
  const [newTotalCap, setNewTotalCap] = useState('1200000');
  const [openGroupId, setOpenGroupId] = useState('');

  const [group, setGroup] = useState<Group | null>(null);
  const [editTotalCap, setEditTotalCap] = useState('');
  const [editMyCap, setEditMyCap] = useState('');
  const [invite, setInvite] = useState<Invitation | null>(null);
  const [openPlanId, setOpenPlanId] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  async function refreshGroup(id: string) {
    setError(null);
    setBusy(true);
    try {
      const g = await getGroup(id);
      setGroup(g);
      setEditTotalCap(String(g.total_cap_vnd));
      const me = g.members.find((m) => m.member_id === profile?.id);
      setEditMyCap(me && me.cap_vnd !== null ? String(me.cap_vnd) : '');
      setRecentIds(rememberGroup(g.id));
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setGroup(null);
      setError(err instanceof ApiError ? `${err.message} (${err.status})` : 'Could not load group.');
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!profile || !selectedGroupId) {
      setGroup(null);
      setInvite(null);
      return;
    }
    void refreshGroup(selectedGroupId);
  }, [profile?.id, selectedGroupId]);

  if (!profile) {
    return (
      <div className="card">
        <h2>Groups</h2>
        <p className="muted">Sign in to create or manage travel groups and spending caps.</p>
        <button type="button" className="btn-primary" onClick={() => onNavigate('/login')}>
          Sign in
        </button>
      </div>
    );
  }

  async function handleCreateGroup(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setStatus(null);
    const total = Number(newTotalCap);
    if (!Number.isInteger(total) || total < 0) {
      setError('Group total cap must be a non-negative whole VND integer.');
      return;
    }
    setBusy(true);
    try {
      const created = await createGroup(total);
      setRecentIds(rememberGroup(created.id));
      onNavigate(`/groups/${created.id}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Could not create group.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateTotalCap(e: FormEvent) {
    e.preventDefault();
    if (!group) return;
    setError(null);
    setStatus(null);
    const total = Number(editTotalCap);
    if (!Number.isInteger(total) || total < 0) {
      setError('Total cap must be a non-negative whole integer.');
      return;
    }
    setBusy(true);
    try {
      await updateGroupCap(group.id, total);
      await refreshGroup(group.id);
      setStatus('Group total cap updated.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? `${err.message} (${err.status})` : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateMyCap(e: FormEvent) {
    e.preventDefault();
    if (!group || !profile) return;
    setError(null);
    setStatus(null);
    const val = Number(editMyCap);
    if (editMyCap.trim() === '' || !Number.isInteger(val) || val < 0) {
      setError('Personal cap must be a non-negative whole VND integer (0 is a valid cap).');
      return;
    }
    setBusy(true);
    try {
      await updatePersonalCap(group.id, profile.id, val);
      await refreshGroup(group.id);
      setStatus('Your personal cap was updated.');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? `${err.message} (${err.status})` : 'Update failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateInvite() {
    if (!group) return;
    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const inv = await createInvite(group.id);
      setInvite(inv);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        onUnauthorized();
        return;
      }
      setError(err instanceof ApiError ? err.message : 'Could not create invite.');
    } finally {
      setBusy(false);
    }
  }

  if (!selectedGroupId) {
    return (
      <div>
        {error && (
          <div className="alert-red" role="alert">
            {error}
          </div>
        )}
        <div className="card">
          <h2>Create a Group</h2>
          <form onSubmit={handleCreateGroup} className="row">
            <div className="field">
              <label htmlFor="new-group-cap">Group total cap (VND)</label>
              <input
                id="new-group-cap"
                type="number"
                min={0}
                step={10000}
                value={newTotalCap}
                onChange={(e) => setNewTotalCap(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Creating...' : 'Create group'}
            </button>
          </form>
        </div>

        <div className="card">
          <h2>Open Group by ID</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (openGroupId.trim()) onNavigate(`/groups/${openGroupId.trim()}`);
            }}
            className="row"
          >
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="open-group-id">Group ID</label>
              <input
                id="open-group-id"
                value={openGroupId}
                onChange={(e) => setOpenGroupId(e.target.value)}
                placeholder="Paste group ID"
              />
            </div>
            <button type="submit" className="btn-secondary">
              Open
            </button>
          </form>
          {recentIds.length > 0 && (
            <div style={{ marginTop: 14 }}>
              <p className="muted" style={{ marginBottom: 6 }}>
                Recent groups on this browser:
              </p>
              <div className="row">
                {recentIds.map((id) => (
                  <button
                    key={id}
                    type="button"
                    className="btn-secondary mono"
                    onClick={() => onNavigate(`/groups/${id}`)}
                  >
                    {id}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const lowestCap = group
    ? group.members.reduce<number | null>(
        (acc, m) => (m.cap_vnd === null ? acc : acc === null ? m.cap_vnd : Math.min(acc, m.cap_vnd)),
        null,
      )
    : null;
  const savedPlans = group ? loadSavedPlans(group.id) : [];

  return (
    <div>
      <p>
        <button type="button" className="btn-secondary" onClick={() => onNavigate('/groups')}>
          ← All Groups
        </button>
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
      {group && (
        <>
          <div className="card">
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ marginBottom: 4 }}>
                  Group <span className="mono">{group.id}</span>
                </h2>
                <p className="muted" style={{ marginTop: 0 }}>
                  Group total cap: <strong>{formatVnd(group.total_cap_vnd)}</strong> · Lowest
                  personal cap:{' '}
                  <strong>{lowestCap === null ? 'No personal cap set' : formatVnd(lowestCap)}</strong>
                </p>
              </div>
              <button
                type="button"
                className="btn-primary"
                onClick={() => onNavigate(`/groups/${group.id}/plan`)}
              >
                Plan a Trip with AI Agent →
              </button>
            </div>

            <h3>Members &amp; Spending Caps</h3>
            <p className="muted">
              Each member can only set their own personal cap (API returns 403 for other members).
              Every member must stay within the lowest set cap in the group.
            </p>
            <table>
              <thead>
                <tr>
                  <th>Member ID</th>
                  <th>Personal Cap</th>
                </tr>
              </thead>
              <tbody>
                {group.members.map((m) => (
                  <tr key={m.member_id}>
                    <td className="mono">
                      {m.member_id}
                      {m.member_id === profile.id && <span className="badge" style={{ marginLeft: 8 }}>you</span>}
                    </td>
                    <td>{m.cap_vnd === null ? 'Unset (unlimited)' : formatVnd(m.cap_vnd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="row" style={{ marginTop: 16 }}>
              <form onSubmit={handleUpdateTotalCap} className="row">
                <div className="field">
                  <label htmlFor="edit-total-cap">Group total cap (VND)</label>
                  <input
                    id="edit-total-cap"
                    type="number"
                    min={0}
                    step={10000}
                    value={editTotalCap}
                    onChange={(e) => setEditTotalCap(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn-secondary" disabled={busy}>
                  Update total cap
                </button>
              </form>

              <form onSubmit={handleUpdateMyCap} className="row">
                <div className="field">
                  <label htmlFor="edit-my-cap">Your personal cap (VND)</label>
                  <input
                    id="edit-my-cap"
                    type="number"
                    min={0}
                    step={10000}
                    value={editMyCap}
                    onChange={(e) => setEditMyCap(e.target.value)}
                    placeholder="e.g. 300000"
                  />
                </div>
                <button type="submit" className="btn-secondary" disabled={busy}>
                  Update my cap
                </button>
              </form>
            </div>
          </div>

          <div className="card">
            <h3>Invite Member by Link</h3>
            <p className="muted">
              Invites expire after 24 hours and are single-use. Share the link below with a group
              member; they must sign in and explicitly click Join.
            </p>
            <button type="button" className="btn-secondary" onClick={handleCreateInvite} disabled={busy}>
              Generate invite link
            </button>
            {invite && (
              <div className="alert-ok" style={{ marginTop: 12 }}>
                <div>
                  <strong>Share link:</strong>{' '}
                  <code className="mono">{`${window.location.origin}/invite/${invite.token}`}</code>
                </div>
                <div className="muted" style={{ marginTop: 4 }}>
                  Expires: {new Date(invite.expires_at).toLocaleString()}
                </div>
              </div>
            )}
          </div>

          <div className="card">
            <h3>Shared Saved Plans</h3>
            <p className="muted">
              Only explicitly saved schedules appear here. Private drafts are hidden from other
              members until Save.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (openPlanId.trim()) {
                  onNavigate(`/groups/${group.id}/plans/${openPlanId.trim()}`);
                }
              }}
              className="row"
            >
              <div className="field" style={{ flex: 1 }}>
                <label htmlFor="open-plan-id">Open saved plan by ID</label>
                <input
                  id="open-plan-id"
                  value={openPlanId}
                  onChange={(e) => setOpenPlanId(e.target.value)}
                  placeholder="Paste saved plan ID"
                />
              </div>
              <button type="submit" className="btn-secondary">
                View Plan
              </button>
            </form>
            {savedPlans.length > 0 && (
              <div className="row" style={{ marginTop: 12 }}>
                {savedPlans.map((ref) => (
                  <button
                    key={ref.planId}
                    type="button"
                    className="btn-secondary mono"
                    onClick={() => onNavigate(`/groups/${group.id}/plans/${ref.planId}`)}
                  >
                    Plan {ref.planId.slice(0, 12)}…
                  </button>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
