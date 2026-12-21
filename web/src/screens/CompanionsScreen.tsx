import { useEffect, useState, type FormEvent } from 'react';
import {
  blockCompanion,
  getCompanionOptIn,
  listCompanions,
  reportCompanion,
  setCompanionOptIn,
} from '../api';
import { AppShell, ErrorNotice } from '../components/Layout';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { Link } from '../router';
import type { CompanionCandidate } from '../types';

export function CompanionsScreen() {
  const { me, authLoading } = useApp();
  const { locale } = useI18n();

  const [optedIn, setOptedIn] = useState(false);
  const [companions, setCompanions] = useState<CompanionCandidate[]>([]);
  const [loading, setLoading] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [reportingAlias, setReportingAlias] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = async () => {
    if (!me) return;
    setLoading(true);
    setError(null);
    try {
      const optRes = await getCompanionOptIn();
      setOptedIn(optRes.opted_in);
      if (optRes.opted_in) {
        const listRes = await listCompanions();
        setCompanions(listRes.companions ?? []);
      } else {
        setCompanions([]);
      }
    } catch {
      setError(locale === 'vi' ? 'Không thể tải danh sách bạn đồng hành.' : 'Could not load companions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id]);

  const handleToggleOptIn = async () => {
    if (!me) return;
    setToggling(true);
    setError(null);
    setNotice(null);
    const next = !optedIn;
    try {
      await setCompanionOptIn(next);
      setOptedIn(next);
      if (next) {
        const listRes = await listCompanions();
        setCompanions(listRes.companions ?? []);
      } else {
        setCompanions([]);
      }
    } catch {
      setError(locale === 'vi' ? 'Không thể cập nhật trạng thái tham gia.' : 'Could not update opt-in state.');
    } finally {
      setToggling(false);
    }
  };

  const handleBlock = async (alias: string) => {
    setError(null);
    setNotice(null);
    try {
      await blockCompanion(alias);
      setCompanions((prev) => prev.filter((c) => c.alias !== alias));
      setNotice(locale === 'vi' ? `Đã chặn ${alias}.` : `Blocked ${alias}.`);
    } catch {
      setError(locale === 'vi' ? 'Không thể chặn tài khoản này.' : 'Could not block companion.');
    }
  };

  const handleReport = async (e: FormEvent, alias: string) => {
    e.preventDefault();
    if (!reportReason.trim()) return;
    setError(null);
    setNotice(null);
    try {
      await reportCompanion(alias, reportReason.trim());
      setReportingAlias(null);
      setReportReason('');
      setNotice(locale === 'vi' ? `Đã gửi báo cáo cho ${alias}.` : `Report submitted for ${alias}.`);
    } catch {
      setError(locale === 'vi' ? 'Không thể gửi báo cáo.' : 'Could not submit report.');
    }
  };

  return (
    <AppShell activeTab="companions">
      <main style={{ maxWidth: 820, margin: '0 auto', padding: '28px 20px 64px' }}>
        <h1 className="font-display" style={{ margin: 0, fontSize: 36 }}>
          {locale === 'vi' ? 'Tìm bạn đồng hành' : 'Travel Companions'}
        </h1>
        <p style={{ margin: '8px 0 24px', color: 'var(--text-muted)' }}>
          {locale === 'vi'
            ? 'Bật chế độ tham gia để xem gợi ý bạn đồng hành ẩn danh theo điểm tương đồng sở thích, có hỗ trợ chặn và báo cáo.'
            : 'Opt in to discover privacy-safe travel companions ranked by match score, with block and report controls.'}
        </p>

        {authLoading ? (
          <div className="skeleton" style={{ height: 140, borderRadius: 16 }} />
        ) : !me ? (
          <section className="v3-card">
            <p style={{ margin: '0 0 12px' }}>
              {locale === 'vi' ? 'Vui lòng đăng nhập để sử dụng tính năng bạn đồng hành.' : 'Please sign in to use travel companions.'}
            </p>
            <Link to="/signin?next=/companions" className="btn-primary">
              {locale === 'vi' ? 'Đăng nhập' : 'Sign in'}
            </Link>
          </section>
        ) : (
          <>
            <section
              className="v3-card"
              style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}
            >
              <div>
                <h2 className="h2" style={{ margin: 0 }}>
                  {optedIn
                    ? locale === 'vi'
                      ? 'Đang bật tìm bạn đồng hành'
                      : 'Opted in to companion discovery'
                    : locale === 'vi'
                      ? 'Chưa bật tìm bạn đồng hành'
                      : 'Not opted in yet'}
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: 14, color: 'var(--text-muted)' }}>
                  {locale === 'vi'
                    ? 'Chỉ hiển thị bí danh ẩn danh — không chia sẻ email hay tên thật.'
                    : 'Only an opaque alias is shown — never your email or real account ID.'}
                </p>
              </div>
              <button
                type="button"
                className={optedIn ? 'btn-outline' : 'btn-primary'}
                style={{ width: 'auto', minHeight: 44, padding: '0 18px' }}
                disabled={toggling}
                onClick={() => void handleToggleOptIn()}
              >
                {optedIn
                  ? locale === 'vi'
                    ? 'Tắt tham gia'
                    : 'Opt out'
                  : locale === 'vi'
                    ? 'Bật tham gia'
                    : 'Opt in'}
              </button>
            </section>

            {error && (
              <div style={{ marginTop: 16 }}>
                <ErrorNotice message={error} onRetry={() => void load()} />
              </div>
            )}
            {notice && (
              <p role="status" style={{ margin: '14px 0 0', color: 'var(--green)', fontWeight: 600 }}>
                {notice}
              </p>
            )}

            {optedIn && (
              <section className="v3-card" style={{ marginTop: 20 }}>
                <h2 className="h2" style={{ marginBottom: 14 }}>
                  {locale === 'vi' ? 'Gợi ý phù hợp' : 'Suggested matches'} ({companions.length})
                </h2>
                {loading ? (
                  <p style={{ color: 'var(--text-muted)' }}>...</p>
                ) : companions.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                    {locale === 'vi'
                      ? 'Chưa có bạn đồng hành nào khác bật tham gia.'
                      : 'No other opted-in travelers yet.'}
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {companions.map((c) => (
                      <article
                        key={c.alias}
                        style={{
                          padding: 14,
                          borderRadius: 12,
                          border: '1px solid var(--line)',
                          background: '#FFFFFF',
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 16 }}>{c.alias}</div>
                            <div style={{ fontSize: 13, color: 'var(--text-muted)', marginTop: 2 }}>
                              {c.match_reason ||
                                (locale === 'vi'
                                  ? `${c.shared_interests} sở thích chung`
                                  : `${c.shared_interests} shared interests`)}
                            </div>
                          </div>
                          <span
                            className="status-pill status-pill--open"
                            style={{ fontWeight: 700 }}
                          >
                            {locale === 'vi' ? `Độ phù hợp ${c.match_score}%` : `Match ${c.match_score}%`}
                          </span>
                        </div>

                        <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ width: 'auto', minHeight: 36, padding: '0 12px', fontSize: 13 }}
                            onClick={() => void handleBlock(c.alias)}
                          >
                            {locale === 'vi' ? 'Chặn' : 'Block'}
                          </button>
                          <button
                            type="button"
                            className="btn-outline"
                            style={{ width: 'auto', minHeight: 36, padding: '0 12px', fontSize: 13 }}
                            onClick={() =>
                              setReportingAlias((cur) => (cur === c.alias ? null : c.alias))
                            }
                          >
                            {locale === 'vi' ? 'Báo cáo' : 'Report'}
                          </button>
                        </div>

                        {reportingAlias === c.alias && (
                          <form
                            onSubmit={(e) => void handleReport(e, c.alias)}
                            style={{ display: 'flex', gap: 8, marginTop: 10 }}
                          >
                            <input
                              type="text"
                              required
                              maxLength={500}
                              value={reportReason}
                              onChange={(e) => setReportReason(e.target.value)}
                              placeholder={locale === 'vi' ? 'Lý do báo cáo...' : 'Reason for reporting...'}
                              style={{
                                flex: 1,
                                minHeight: 38,
                                border: '1px solid var(--control-border)',
                                borderRadius: 10,
                                padding: '0 12px',
                              }}
                            />
                            <button
                              type="submit"
                              className="btn-primary btn-primary-sm"
                              style={{ minHeight: 38, padding: '0 14px' }}
                            >
                              {locale === 'vi' ? 'Gửi' : 'Submit'}
                            </button>
                          </form>
                        )}
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
