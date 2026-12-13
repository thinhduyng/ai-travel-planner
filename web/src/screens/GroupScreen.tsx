import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ApiError,
  createGroup,
  createInvite,
  getGroup,
  updateGroupCap,
  updatePersonalCap,
} from '../api';
import {
  CurrencyInput,
  formatCurrencyInputString,
  parseCurrencyDigits,
} from '../components/CurrencyInput';
import {
  IconCheck,
  IconChevronDown,
  IconChevronRight,
  IconCopy,
  IconLink,
  IconPlus,
} from '../components/Icons';
import { AppShell, ErrorNotice, SheetDialog } from '../components/Layout';
import { SignInForm } from '../components/SignInForm';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { Link, useRouter } from '../router';
import {
  formatCurrency,
  formatShortGroupId,
  loadRecentGroups,
  loadSavedPlans,
  rememberGroup,
} from '../storage';
import type { Group, Invitation } from '../types';

function formatCountdown(expiresAtIso: string): string {
  const ms = Date.parse(expiresAtIso) - Date.now();
  if (!Number.isFinite(ms) || ms <= 0) return '00:00';
  const totalMin = Math.floor(ms / 60000);
  const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
  const mm = String(totalMin % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function GroupScreen({ groupId }: { groupId?: string }) {
  const { me, authLoading, handleUnauthorized } = useApp();
  const { t, locale } = useI18n();
  const { navigate } = useRouter();

  const [recentGroups, setRecentGroups] = useState<string[]>(() => loadRecentGroups());
  const [group, setGroup] = useState<Group | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Switcher & create / open-by-ID
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [newCapInput, setNewCapInput] = useState('3.000.000');
  const [openGroupIdInput, setOpenGroupIdInput] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [hubError, setHubError] = useState<string | null>(null);

  // Group cap edit sheet
  const [groupCapSheetOpen, setGroupCapSheetOpen] = useState(false);
  const [editGroupCapInput, setEditGroupCapInput] = useState('');
  const [savingGroupCap, setSavingGroupCap] = useState(false);
  const [groupCapError, setGroupCapError] = useState<string | null>(null);

  // Personal cap inline editor
  const [editingMyCap, setEditingMyCap] = useState(false);
  const [capMode, setCapMode] = useState<'unlimited' | 'custom' | 'zero'>('custom');
  const [myCapInput, setMyCapInput] = useState('1.000.000');
  const [savingMyCap, setSavingMyCap] = useState(false);
  const [myCapError, setMyCapError] = useState<string | null>(null);

  // Invite link (memory-only, shown once, never stored)
  const [invite, setInvite] = useState<Invitation | null>(null);
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  // Saved plan open-by-ID
  const [openPlanId, setOpenPlanId] = useState('');

  useEffect(() => {
    if (!groupId && me && !authLoading) {
      const list = loadRecentGroups();
      setRecentGroups(list);
      if (list.length > 0) {
        navigate(`/groups/${encodeURIComponent(list[0])}`, { replace: true });
      }
    }
  }, [groupId, me, authLoading, navigate]);

  const fetchGroup = useCallback(async () => {
    if (!groupId || !me) return;
    setLoading(true);
    setError(null);
    try {
      const g = await getGroup(groupId);
      setGroup(g);
      setRecentGroups(rememberGroup(g.id));
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 401) {
          handleUnauthorized();
        } else if (err.status === 403) {
          setError(t.errForbidden);
        } else if (err.status === 404) {
          setError(t.errNotFound);
        } else {
          setError(t.errServiceUnavailable);
        }
      } else {
        setError(t.errGeneric);
      }
      setGroup(null);
    } finally {
      setLoading(false);
    }
  }, [groupId, me, handleUnauthorized, t.errForbidden, t.errGeneric, t.errNotFound, t.errServiceUnavailable]);

  useEffect(() => {
    setInvite(null);
    setInviteCopied(false);
    setEditingMyCap(false);
    void fetchGroup();
  }, [fetchGroup]);

  useEffect(() => {
    if (!invite) return;
    const id = window.setInterval(() => setTick((n) => n + 1), 30000);
    return () => window.clearInterval(id);
  }, [invite]);

  const myMember = useMemo(
    () => group?.members.find((m) => m.member_id === me?.id) ?? null,
    [group, me],
  );

  const lowestPersonalCap = useMemo(() => {
    if (!group) return null;
    const caps = group.members
      .map((m) => m.cap_vnd)
      .filter((c): c is number => c !== null && c !== undefined);
    return caps.length > 0 ? Math.min(...caps) : null;
  }, [group]);

  const savedPlans = useMemo(
    () => (groupId ? loadSavedPlans(groupId) : []),
    [groupId],
  );

  const openPersonalCapEditor = () => {
    if (!myMember) return;
    setMyCapError(null);
    if (myMember.cap_vnd === null) {
      setCapMode('custom');
      setMyCapInput(formatCurrencyInputString(1000000, locale));
    } else if (myMember.cap_vnd === 0) {
      setCapMode('zero');
      setMyCapInput('0');
    } else {
      setCapMode('custom');
      setMyCapInput(formatCurrencyInputString(myMember.cap_vnd, locale));
    }
    setEditingMyCap(true);
  };

  const handleSavePersonalCap = async () => {
    if (!group || !me || !myMember) return;
    setMyCapError(null);
    if (capMode === 'unlimited') {
      setEditingMyCap(false);
      return;
    }
    const val = capMode === 'zero' ? 0 : parseCurrencyDigits(myCapInput);
    if (val === null) {
      setMyCapError(t.invalidAmountError);
      return;
    }
    setSavingMyCap(true);
    try {
      await updatePersonalCap(group.id, me.id, val);
      setEditingMyCap(false);
      await fetchGroup();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else {
        setMyCapError(t.errServiceUnavailable);
      }
    } finally {
      setSavingMyCap(false);
    }
  };

  const handleSaveGroupCap = async (e: FormEvent) => {
    e.preventDefault();
    if (!group) return;
    setGroupCapError(null);
    const val = parseCurrencyDigits(editGroupCapInput);
    if (val === null) {
      setGroupCapError(t.invalidAmountError);
      return;
    }
    setSavingGroupCap(true);
    try {
      await updateGroupCap(group.id, val);
      setGroupCapSheetOpen(false);
      await fetchGroup();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else {
        setGroupCapError(t.errServiceUnavailable);
      }
    } finally {
      setSavingGroupCap(false);
    }
  };

  const handleCreateGroup = async (e: FormEvent) => {
    e.preventDefault();
    setHubError(null);
    const val = parseCurrencyDigits(newCapInput);
    if (val === null) {
      setHubError(t.invalidAmountError);
      return;
    }
    setCreatingGroup(true);
    try {
      const created = await createGroup(val);
      setRecentGroups(rememberGroup(created.id));
      setSwitcherOpen(false);
      navigate(`/groups/${encodeURIComponent(created.id)}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else {
        setHubError(t.errServiceUnavailable);
      }
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleOpenById = async (e: FormEvent) => {
    e.preventDefault();
    const targetId = openGroupIdInput.trim();
    if (!targetId) return;
    setHubError(null);
    try {
      const g = await getGroup(targetId);
      setRecentGroups(rememberGroup(g.id));
      setOpenGroupIdInput('');
      setSwitcherOpen(false);
      navigate(`/groups/${encodeURIComponent(g.id)}`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else if (err instanceof ApiError && (err.status === 403 || err.status === 404)) {
        setHubError(err.status === 403 ? t.errForbidden : t.errNotFound);
      } else {
        setHubError(t.errServiceUnavailable);
      }
    }
  };

  const handleGenerateInvite = async () => {
    if (!group || creatingInvite) return;
    setCreatingInvite(true);
    setInviteError(null);
    setInviteCopied(false);
    try {
      const inv = await createInvite(group.id);
      setInvite(inv);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        handleUnauthorized();
      } else {
        setInviteError(t.errServiceUnavailable);
      }
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!invite) return;
    const url = `${window.location.origin}/join#${invite.token}`;
    try {
      await navigator.clipboard.writeText(url);
      setInviteCopied(true);
    } catch {
      setInviteCopied(false);
    }
  };

  const handleOpenPlanById = (e: FormEvent) => {
    e.preventDefault();
    if (!groupId || !openPlanId.trim()) return;
    navigate(
      `/groups/${encodeURIComponent(groupId)}/plans/${encodeURIComponent(openPlanId.trim())}`,
    );
  };

  if (authLoading) {
    return (
      <AppShell activeTab="groups">
        <div className="page-responsive" style={{ padding: 20 }}>
          <div className="skeleton" style={{ height: 36, width: '40%' }} />
          <div className="skeleton" style={{ height: 50, marginTop: 20 }} />
        </div>
      </AppShell>
    );
  }

  if (!me) {
    return (
      <AppShell activeTab="groups">
        <div className="auth-split-shell">
          <div className="auth-split-aside tile-band">
            <div className="surface-card" style={{ background: 'var(--bg-page)' }}>
              <h2 className="font-display" style={{ margin: 0, fontSize: 28, lineHeight: 1.2 }}>
                {t.navGroups}
              </h2>
              <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.55, color: 'var(--text-muted)' }}>
                {t.signInSubtitle}
              </p>
            </div>
          </div>
          <div className="auth-split-main">
            <h1 className="h1">{t.signInTitle}</h1>
            <p style={{ margin: '8px 0 22px', fontSize: 15, color: 'var(--text-muted)' }}>
              {t.signInSubtitle}
            </p>
            <SignInForm />
          </div>
        </div>
      </AppShell>
    );
  }

  // Empty hub when no groupId selected
  if (!groupId) {
    return (
      <AppShell activeTab="groups">
        <div className="page-responsive" style={{ padding: '24px 20px 32px' }}>
          <h1 className="h1">{t.noGroupsTitle}</h1>
          <p style={{ margin: '8px 0 24px', fontSize: 15, color: 'var(--text-muted)', maxWidth: 620 }}>
            {t.noGroupsDesc}
          </p>

          {hubError && (
            <div style={{ marginBottom: 16 }}>
              <ErrorNotice message={hubError} />
            </div>
          )}

          <div className="split-2col">
            <form
              onSubmit={(e) => void handleCreateGroup(e)}
              className="surface-card"
              style={{ display: 'flex', flexDirection: 'column', gap: 14 }}
            >
              <h2 className="h2">{t.createGroupTitle}</h2>
              <div className="field">
                <span>{t.createGroupCapLabel}</span>
                <CurrencyInput
                  value={newCapInput}
                  onChange={setNewCapInput}
                  locale={locale}
                  ariaLabel={t.createGroupCapLabel}
                  presets={[1000000, 2000000, 3000000, 5000000]}
                />
              </div>
              <button type="submit" className="btn-primary" disabled={creatingGroup}>
                {t.createGroupBtn}
              </button>
            </form>

            <form
              onSubmit={(e) => void handleOpenById(e)}
              className="surface-card"
              style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
            >
              <h2 className="h2">{t.openGroupByIdLabel}</h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  value={openGroupIdInput}
                  onChange={(e) => setOpenGroupIdInput(e.target.value)}
                  placeholder={t.openGroupByIdPlaceholder}
                  aria-label={t.openGroupByIdPlaceholder}
                  style={{
                    flex: 1,
                    minHeight: 48,
                    border: '1px solid var(--control-border)',
                    borderRadius: 12,
                    padding: '0 14px',
                    fontSize: 15,
                    background: '#FFFFFF',
                  }}
                />
                <button
                  type="submit"
                  className="btn-outline"
                  style={{ width: 'auto', padding: '0 18px', whiteSpace: 'nowrap' }}
                >
                  {t.openBtn}
                </button>
              </div>
            </form>
          </div>
        </div>
      </AppShell>
    );
  }

  const shortId = formatShortGroupId(groupId);
  const expiryDisplay = invite ? formatCountdown(invite.expires_at) : '';
  void tick;

  const renderGroupBudgetSection = () => {
    if (!group) return null;
    return (
      <section>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h2 className="h2">{t.groupBudget}</h2>
          <button
            type="button"
            className="btn-text"
            style={{ fontSize: 14, minHeight: 36 }}
            onClick={() => {
              setEditGroupCapInput(formatCurrencyInputString(group.total_cap_vnd, locale));
              setGroupCapError(null);
              setGroupCapSheetOpen(true);
            }}
          >
            {t.edit}
          </button>
        </div>
        <p className="tabular" style={{ margin: '6px 0 0', fontSize: 26, fontWeight: 700 }}>
          {formatCurrency(group.total_cap_vnd, locale)}
        </p>
        <p style={{ margin: '4px 0 0', fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>
          {t.groupBudgetHelp}
        </p>
      </section>
    );
  };

  const renderMembersSection = () => {
    if (!group) return null;
    return (
      <section>
        <h2 className="h2">{t.membersAndCaps}</h2>
        <p style={{ margin: '6px 0 4px', fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>
          {lowestPersonalCap !== null ? (
            <>
              {t.effectiveCapPrefix}{' '}
              <b className="tabular" style={{ color: 'var(--text)' }}>
                {formatCurrency(lowestPersonalCap, locale)}
              </b>
              .
            </>
          ) : (
            t.noCapSetYet
          )}
        </p>

        {group.members.map((m) => {
          const isMe = m.member_id === me.id;
          const capText = m.cap_vnd === null ? t.unlimited : formatCurrency(m.cap_vnd, locale);
          return (
            <div key={m.member_id} className="list-row" style={{ gap: 12 }}>
              <span className="avatar-circle">{m.member_id.slice(0, 1).toUpperCase()}</span>
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>
                  {m.member_id}{' '}
                  {isMe && (
                    <span style={{ fontWeight: 400, color: 'var(--text-muted)' }}>{t.youTag}</span>
                  )}
                </span>
                <span
                  className="tabular"
                  style={{ display: 'block', marginTop: 2, fontSize: 13, color: 'var(--text-muted)' }}
                >
                  {capText}
                </span>
              </span>
              {isMe && (
                <button
                  type="button"
                  className="btn-text"
                  style={{ fontSize: 14, padding: '10px 0 10px 8px' }}
                  onClick={() => (editingMyCap ? setEditingMyCap(false) : openPersonalCapEditor())}
                >
                  {editingMyCap ? t.close : t.edit}
                </button>
              )}
            </div>
          );
        })}

        {editingMyCap && myMember && (
          <section
            id="cap"
            aria-labelledby="cap-title"
            style={{
              marginTop: 16,
              padding: 16,
              borderRadius: 14,
              background: 'var(--bg-editing)',
              border: '1px solid var(--line-card)',
            }}
          >
            <h3 id="cap-title" style={{ margin: '0 0 4px', fontSize: 16, fontWeight: 700 }}>
              {t.yourPersonalCap}
            </h3>
            <div role="radiogroup">
              {myMember.cap_vnd === null && (
                <label className="opt-row">
                  <input
                    type="radio"
                    name="personal-cap"
                    checked={capMode === 'unlimited'}
                    onChange={() => setCapMode('unlimited')}
                  />
                  <span>
                    {t.unlimited}{' '}
                    <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
                      {t.currentlyActive}
                    </span>
                  </span>
                </label>
              )}

              <label className="opt-row">
                <input
                  type="radio"
                  name="personal-cap"
                  checked={capMode === 'custom'}
                  onChange={() => setCapMode('custom')}
                />
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', marginBottom: 8 }}>{t.setBudgetOption}</span>
                  <CurrencyInput
                    value={myCapInput}
                    onChange={(v) => {
                      setCapMode('custom');
                      setMyCapInput(v);
                    }}
                    onFocus={() => setCapMode('custom')}
                    locale={locale}
                    ariaLabel={t.maxBudgetAria}
                    presets={[500000, 800000, 1000000, 1500000]}
                  />
                </span>
              </label>

              <label className="opt-row">
                <input
                  type="radio"
                  name="personal-cap"
                  checked={capMode === 'zero'}
                  onChange={() => setCapMode('zero')}
                />
                <span>
                  0 ₫{' '}
                  <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>{t.zeroCapHint}</span>
                </span>
              </label>
            </div>

            <p style={{ margin: '4px 0 12px', fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>
              {t.capCannotRevertNote}
            </p>

            {myCapError && (
              <div style={{ marginBottom: 12 }}>
                <ErrorNotice message={myCapError} />
              </div>
            )}

            <button
              type="button"
              className="btn-primary"
              disabled={savingMyCap}
              onClick={() => void handleSavePersonalCap()}
            >
              {t.saveBudget}
            </button>
          </section>
        )}
      </section>
    );
  };

  const renderInviteSection = () => (
    <section>
      <h2 className="h2">{t.inviteMembers}</h2>
      <p style={{ margin: '6px 0 12px', fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>
        {t.inviteDesc}
      </p>

      {inviteError && (
        <div style={{ marginBottom: 12 }}>
          <ErrorNotice message={inviteError} />
        </div>
      )}

      {!invite ? (
        <button
          type="button"
          className="btn-outline"
          disabled={creatingInvite}
          onClick={() => void handleGenerateInvite()}
        >
          <IconLink size={16} />
          {t.createInviteLink}
        </button>
      ) : (
        <>
          <div style={{ display: 'flex', gap: 8 }}>
            <span
              style={{
                flex: 1,
                minWidth: 0,
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                minHeight: 46,
                padding: '0 12px',
                border: '1px solid var(--control-border)',
                borderRadius: 12,
                background: 'var(--bg-surface)',
                fontSize: 13,
                fontFamily: 'ui-monospace, SFMono-Regular, monospace',
                overflow: 'hidden',
                whiteSpace: 'nowrap',
                textOverflow: 'ellipsis',
              }}
            >
              <IconLink size={16} />
              <span>…/join#{invite.token.slice(0, 10)}…</span>
            </span>
            <button
              type="button"
              className="btn-primary btn-primary-sm"
              style={{ minHeight: 46, padding: '0 14px', whiteSpace: 'nowrap' }}
              onClick={() => void handleCopyInvite()}
            >
              {inviteCopied ? <IconCheck size={15} /> : <IconCopy size={15} />}
              {inviteCopied ? t.copied : t.copyLink}
            </button>
          </div>
          <p className="tabular" style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
            {t.inviteExpiryNote(expiryDisplay)}
          </p>
        </>
      )}
    </section>
  );

  const renderSavedPlansSection = () => {
    if (!group) return null;
    return (
      <section>
        <h2 className="h2">{t.savedPlansTitle}</h2>
        {savedPlans.length === 0 ? (
          <p style={{ margin: '8px 0 0', fontSize: 13, color: 'var(--text-muted)' }}>
            {t.noSavedPlansDevice}
          </p>
        ) : (
          savedPlans.map((ref) => (
            <Link
              key={ref.planId}
              to={`/groups/${encodeURIComponent(group.id)}/plans/${encodeURIComponent(ref.planId)}`}
              className="list-row"
            >
              <span style={{ flex: 1, minWidth: 0 }}>
                <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>
                  {ref.summary || `${t.savedPlanDefaultTitle} · #${ref.planId.slice(-4).toUpperCase()}`}
                </span>
                <span style={{ display: 'block', marginTop: 2, fontSize: 13, color: 'var(--text-muted)' }}>
                  {t.savedOnDevice}
                </span>
              </span>
              <IconChevronRight size={18} style={{ color: 'var(--text-faint)' }} />
            </Link>
          ))
        )}

        <form onSubmit={handleOpenPlanById} style={{ display: 'flex', gap: 8, marginTop: 14 }}>
          <input
            value={openPlanId}
            onChange={(e) => setOpenPlanId(e.target.value)}
            placeholder={t.openPlanByIdPlaceholder}
            aria-label={t.openPlanByIdPlaceholder}
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 44,
              border: '1px solid var(--control-border)',
              borderRadius: 12,
              padding: '0 12px',
              fontSize: 14,
              background: '#FFFFFF',
            }}
          />
          <button
            type="submit"
            className="btn-outline"
            style={{ width: 'auto', minHeight: 44, padding: '0 16px' }}
          >
            {t.openBtn}
          </button>
        </form>
      </section>
    );
  };

  return (
    <AppShell activeTab="groups">
      <div className="page-responsive" style={{ paddingBottom: 32 }}>
        {/* Header (Mobile: stacked, Desktop: title + CTA row) */}
        <header
          style={{
            padding: '14px 20px 0',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 16,
          }}
        >
          <div>
            <button
              type="button"
              onClick={() => {
                setHubError(null);
                setSwitcherOpen(true);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                border: 0,
                background: 'transparent',
                padding: 0,
                minHeight: 36,
                fontSize: 13,
                fontWeight: 600,
                color: 'var(--text-muted)',
              }}
            >
              {t.recentGroups}
              <IconChevronDown size={16} />
            </button>
            <h1 className="h1" style={{ marginTop: 2 }}>
              {t.groupTitle(shortId)}
            </h1>
            {group && (
              <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
                {t.memberCount(group.members.length)}
              </p>
            )}
          </div>

          {group && (
            <div className="desktop-only">
              <Link
                to={`/groups/${encodeURIComponent(group.id)}/new`}
                className="btn-primary"
                style={{ width: 'auto', padding: '0 26px' }}
              >
                <IconPlus size={18} />
                {t.createNewPlan}
              </Link>
            </div>
          )}
        </header>

        {loading && !group ? (
          <div style={{ padding: 20 }}>
            <div className="skeleton" style={{ height: 50 }} />
            <div className="skeleton" style={{ height: 140, marginTop: 20 }} />
          </div>
        ) : error || !group ? (
          <div style={{ padding: 20 }}>
            <ErrorNotice message={error || t.errNotFound} onRetry={() => void fetchGroup()} />
            <button
              type="button"
              className="btn-outline"
              style={{ marginTop: 14, width: 'auto', padding: '0 20px' }}
              onClick={() => setSwitcherOpen(true)}
            >
              {t.recentGroups}
            </button>
          </div>
        ) : (
          <>
            {/* Mobile layout (M5) */}
            <div className="mobile-only">
              <div style={{ padding: '18px 20px 0' }}>
                <Link to={`/groups/${encodeURIComponent(group.id)}/new`} className="btn-primary">
                  {t.createNewPlan}
                </Link>
              </div>
              <div style={{ padding: '26px 20px 0', display: 'flex', flexDirection: 'column', gap: 26 }}>
                {renderGroupBudgetSection()}
                {renderMembersSection()}
                {renderInviteSection()}
                {renderSavedPlansSection()}
              </div>
            </div>

            {/* Desktop layout (D5 v3 DesktopGroup: left members/cap cards, right group cap/invite/saved plans cards) */}
            <div
              className="desktop-only-flex"
              style={{ flexWrap: 'wrap', gap: 24, padding: '28px 20px 0', alignItems: 'flex-start' }}
            >
              <div style={{ flex: '3 1 520px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
                <div className="v3-card">{renderMembersSection()}</div>
              </div>

              <div style={{ flex: '2 1 340px', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 24 }}>
                <div className="v3-card">{renderGroupBudgetSection()}</div>
                <div className="v3-card">{renderInviteSection()}</div>
                <div className="v3-card">{renderSavedPlansSection()}</div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Group Cap Edit Sheet */}
      <SheetDialog
        open={groupCapSheetOpen}
        onClose={() => setGroupCapSheetOpen(false)}
        titleId="group-cap-sheet-title"
      >
        <h2 id="group-cap-sheet-title" className="font-display" style={{ margin: 0, fontSize: 22 }}>
          {t.editGroupBudgetTitle}
        </h2>
        <p style={{ margin: '8px 0 16px', fontSize: 14, color: 'var(--text-muted)' }}>
          {t.groupBudgetHelp}
        </p>
        <form onSubmit={(e) => void handleSaveGroupCap(e)} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {groupCapError && <ErrorNotice message={groupCapError} />}
          <CurrencyInput
            value={editGroupCapInput}
            onChange={setEditGroupCapInput}
            locale={locale}
            ariaLabel={t.groupBudget}
            presets={[1000000, 2000000, 3000000, 5000000]}
          />
          <button type="submit" className="btn-primary" disabled={savingGroupCap}>
            {t.saveBudget}
          </button>
          <button
            type="button"
            className="btn-text"
            style={{ justifyContent: 'center', color: 'var(--text)' }}
            onClick={() => setGroupCapSheetOpen(false)}
          >
            {t.cancel}
          </button>
        </form>
      </SheetDialog>

      {/* Recent Groups Switcher + Create / Open Sheet */}
      <SheetDialog
        open={switcherOpen}
        onClose={() => setSwitcherOpen(false)}
        titleId="group-switcher-title"
      >
        <h2 id="group-switcher-title" className="font-display" style={{ margin: 0, fontSize: 22 }}>
          {t.recentGroups}
        </h2>

        {hubError && (
          <div style={{ marginTop: 12 }}>
            <ErrorNotice message={hubError} />
          </div>
        )}

        {recentGroups.length > 0 && (
          <div style={{ marginTop: 10 }}>
            {recentGroups.map((gid) => (
              <button
                key={gid}
                type="button"
                className="list-row"
                style={{
                  width: '100%',
                  borderLeft: 0,
                  borderRight: 0,
                  borderTop: 0,
                  background: 'transparent',
                  textAlign: 'left',
                }}
                onClick={() => {
                  setSwitcherOpen(false);
                  navigate(`/groups/${encodeURIComponent(gid)}`);
                }}
              >
                <span style={{ flex: 1 }}>
                  <span style={{ display: 'block', fontSize: 15, fontWeight: 600 }}>
                    {t.groupTitle(formatShortGroupId(gid))}
                  </span>
                  <span style={{ display: 'block', fontSize: 12, color: 'var(--text-muted)' }}>
                    {t.groupIdCopyLabel(gid)}
                  </span>
                </span>
                <IconChevronRight size={18} style={{ color: 'var(--text-faint)' }} />
              </button>
            ))}
          </div>
        )}

        <form
          onSubmit={(e) => void handleCreateGroup(e)}
          style={{ marginTop: 18, paddingTop: 16, borderTop: '1px solid var(--line)', display: 'flex', flexDirection: 'column', gap: 10 }}
        >
          <p style={{ margin: 0, fontSize: 15, fontWeight: 700 }}>{t.createGroupTitle}</p>
          <CurrencyInput
            value={newCapInput}
            onChange={setNewCapInput}
            locale={locale}
            ariaLabel={t.createGroupCapLabel}
            presets={[2000000, 3000000, 5000000]}
          />
          <button type="submit" className="btn-primary" disabled={creatingGroup}>
            {t.createGroupBtn}
          </button>
        </form>

        <form
          onSubmit={(e) => void handleOpenById(e)}
          style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--line)' }}
        >
          <label className="field">
            {t.openGroupByIdLabel}
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                value={openGroupIdInput}
                onChange={(e) => setOpenGroupIdInput(e.target.value)}
                placeholder={t.openGroupByIdPlaceholder}
              />
              <button type="submit" className="btn-outline" style={{ width: 'auto', padding: '0 16px' }}>
                {t.openBtn}
              </button>
            </div>
          </label>
        </form>
      </SheetDialog>
    </AppShell>
  );
}
