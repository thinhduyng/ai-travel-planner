import { useEffect, useState, type FormEvent } from 'react';
import {
  ApiError,
  createProblemReport,
  listAdminProblemReports,
  listMyProblemReports,
  searchPlaces,
} from '../api';
import { AppShell, ErrorNotice } from '../components/Layout';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { Link, useRouter } from '../router';
import type { Place, ProblemReport, ProblemReportCategory } from '../types';

const CATEGORIES: Array<{ value: ProblemReportCategory; vi: string; en: string }> = [
  { value: 'closed', vi: 'Địa điểm đã đóng cửa', en: 'Place is closed' },
  { value: 'wrong_price', vi: 'Sai giá vé / thực đơn', en: 'Wrong price' },
  { value: 'too_far', vi: 'Quá xa / di chuyển bất hợp lý', en: 'Too far' },
  { value: 'not_a_good_fit', vi: 'Không phù hợp sở thích', en: 'Not a good fit' },
];

export function ReportsScreen() {
  const { me, authLoading } = useApp();
  const { locale } = useI18n();
  const { location } = useRouter();

  const params = new URLSearchParams(location.search);
  const [runId, setRunId] = useState(params.get('run_id') ?? '');
  const [placeId, setPlaceId] = useState(params.get('place_id') ?? '');
  const [category, setCategory] = useState<ProblemReportCategory>('closed');
  const [details, setDetails] = useState('');

  const [myReports, setMyReports] = useState<ProblemReport[]>([]);
  const [adminReports, setAdminReports] = useState<ProblemReport[]>([]);
  const [placesById, setPlacesById] = useState<Record<string, Place>>({});
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const isAdmin = me?.role === 'admin';

  const loadReports = async () => {
    if (!me) return;
    setLoading(true);
    setError(null);
    try {
      const [mine, placesRes, adminRes] = await Promise.all([
        listMyProblemReports(),
        searchPlaces({}),
        isAdmin ? listAdminProblemReports() : Promise.resolve({ reports: [] }),
      ]);
      setMyReports(mine.reports ?? []);
      setAdminReports(adminRes.reports ?? []);
      const byId: Record<string, Place> = {};
      for (const p of placesRes.places ?? []) byId[p.id] = p;
      setPlacesById(byId);
    } catch {
      setError(locale === 'vi' ? 'Không thể tải danh sách báo lỗi.' : 'Could not load problem reports.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, isAdmin]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!me) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const created = await createProblemReport({
        run_id: runId.trim(),
        place_id: placeId.trim() || undefined,
        category,
        details: details.trim(),
      });
      setMyReports((prev) => [created, ...prev]);
      if (isAdmin) {
        setAdminReports((prev) => [created, ...prev]);
      }
      setDetails('');
      setNotice(
        locale === 'vi'
          ? 'Đã gửi báo lỗi và gắn với mã run log.'
          : 'Problem report submitted and linked to run log.',
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 400) {
        setError(
          locale === 'vi'
            ? 'Mã run_id phải gồm đúng 32 ký tự hex (từ một lần chạy AI).'
            : 'run_id must be a valid 32-character hex ID from an agent run.',
        );
      } else {
        setError(locale === 'vi' ? 'Không thể gửi báo lỗi.' : 'Could not submit report.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const categoryLabel = (value: string) => {
    const found = CATEGORIES.find((c) => c.value === value);
    if (!found) return value;
    return locale === 'vi' ? found.vi : found.en;
  };

  const renderReportCard = (report: ProblemReport) => {
    const place = report.place_id ? placesById[report.place_id] : undefined;
    return (
      <article
        key={report.id}
        style={{
          padding: '14px 16px',
          borderRadius: 12,
          border: '1px solid var(--line)',
          background: '#FFFFFF',
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', justifyContent: 'space-between' }}>
          <span className="kind-tag">{categoryLabel(report.category)}</span>
          <code style={{ fontSize: 12, color: 'var(--text-muted)' }}>run_id: {report.run_id}</code>
        </div>
        {report.place_id && (
          <p style={{ margin: '8px 0 0', fontSize: 14, fontWeight: 600 }}>
            <Link to={`/places/${encodeURIComponent(report.place_id)}`}>
              {place ? (locale === 'en' && place.name_en ? place.name_en : place.name) : report.place_id}
            </Link>
          </p>
        )}
        {report.details && <p style={{ margin: '6px 0 0', fontSize: 14 }}>{report.details}</p>}
      </article>
    );
  };

  return (
    <AppShell activeTab="reports">
      <main style={{ maxWidth: 860, margin: '0 auto', padding: '28px 20px 64px' }}>
        <h1 className="font-display" style={{ margin: 0, fontSize: 36 }}>
          {locale === 'vi' ? 'Báo lỗi lịch trình & địa điểm' : 'Report a problem'}
        </h1>
        <p style={{ margin: '8px 0 24px', color: 'var(--text-muted)' }}>
          {locale === 'vi'
            ? 'Báo cáo điểm đến đóng cửa, sai giá hoặc không phù hợp — mỗi báo cáo được gắn với run_id của lần tạo lịch trình.'
            : 'Report a closed stop, wrong price, or bad fit — each report links directly to the planning run_id.'}
        </p>

        {authLoading ? (
          <div className="skeleton" style={{ height: 140, borderRadius: 16 }} />
        ) : !me ? (
          <section className="v3-card">
            <p style={{ margin: '0 0 12px' }}>
              {locale === 'vi' ? 'Vui lòng đăng nhập để gửi và xem báo lỗi.' : 'Please sign in to submit and view reports.'}
            </p>
            <Link to="/signin?next=/reports" className="btn-primary">
              {locale === 'vi' ? 'Đăng nhập' : 'Sign in'}
            </Link>
          </section>
        ) : (
          <>
            <section className="v3-card">
              <h2 className="h2" style={{ marginBottom: 14 }}>
                {locale === 'vi' ? 'Gửi báo lỗi mới' : 'Submit a problem report'}
              </h2>
              <form onSubmit={(e) => void handleSubmit(e)} style={{ display: 'grid', gap: 12 }}>
                <label style={{ display: 'grid', gap: 4, fontSize: 14 }}>
                  <span>run_id (32 hex)</span>
                  <input
                    type="text"
                    required
                    value={runId}
                    onChange={(e) => setRunId(e.target.value)}
                    placeholder="0123456789abcdef0123456789abcdef"
                    style={{
                      minHeight: 42,
                      border: '1px solid var(--control-border)',
                      borderRadius: 10,
                      padding: '0 12px',
                      fontFamily: 'monospace',
                    }}
                  />
                </label>

                <label style={{ display: 'grid', gap: 4, fontSize: 14 }}>
                  <span>{locale === 'vi' ? 'Mã địa điểm (tuỳ chọn)' : 'Place ID (optional)'}</span>
                  <input
                    type="text"
                    value={placeId}
                    onChange={(e) => setPlaceId(e.target.value)}
                    placeholder="p001"
                    style={{
                      minHeight: 42,
                      border: '1px solid var(--control-border)',
                      borderRadius: 10,
                      padding: '0 12px',
                    }}
                  />
                </label>

                <label style={{ display: 'grid', gap: 4, fontSize: 14 }}>
                  <span>{locale === 'vi' ? 'Loại vấn đề' : 'Issue category'}</span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ProblemReportCategory)}
                    style={{
                      minHeight: 42,
                      border: '1px solid var(--control-border)',
                      borderRadius: 10,
                      padding: '0 12px',
                      background: '#FFFFFF',
                    }}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {locale === 'vi' ? c.vi : c.en}
                      </option>
                    ))}
                  </select>
                </label>

                <label style={{ display: 'grid', gap: 4, fontSize: 14 }}>
                  <span>{locale === 'vi' ? 'Chi tiết' : 'Details'}</span>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={details}
                    onChange={(e) => setDetails(e.target.value)}
                    placeholder={
                      locale === 'vi'
                        ? 'Mô tả ngắn vấn đề gặp phải...'
                        : 'Describe what was closed, mispriced, or off...'
                    }
                    style={{
                      border: '1px solid var(--control-border)',
                      borderRadius: 10,
                      padding: 12,
                      fontFamily: 'inherit',
                    }}
                  />
                </label>

                <div>
                  <button type="submit" className="btn-primary" disabled={submitting || !runId.trim()}>
                    {submitting
                      ? locale === 'vi'
                        ? 'Đang gửi...'
                        : 'Submitting...'
                      : locale === 'vi'
                        ? 'Gửi báo lỗi'
                        : 'Submit report'}
                  </button>
                </div>
              </form>
              {error && (
                <div style={{ marginTop: 12 }}>
                  <ErrorNotice message={error} />
                </div>
              )}
              {notice && (
                <p role="status" style={{ margin: '12px 0 0', color: 'var(--green)', fontWeight: 600 }}>
                  {notice}
                </p>
              )}
            </section>

            <section className="v3-card" style={{ marginTop: 20 }}>
              <h2 className="h2" style={{ marginBottom: 12 }}>
                {locale === 'vi' ? 'Báo lỗi của bạn' : 'Your reports'} ({myReports.length})
              </h2>
              {loading ? (
                <p style={{ color: 'var(--text-muted)' }}>...</p>
              ) : myReports.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                  {locale === 'vi' ? 'Chưa có báo lỗi nào.' : 'No reports yet.'}
                </p>
              ) : (
                <div style={{ display: 'grid', gap: 10 }}>{myReports.map(renderReportCard)}</div>
              )}
            </section>

            {isAdmin && (
              <section className="v3-card" style={{ marginTop: 20 }}>
                <h2 className="h2" style={{ marginBottom: 12 }}>
                  {locale === 'vi' ? 'Tất cả báo lỗi (Admin)' : 'All reports (Admin)'} ({adminReports.length})
                </h2>
                {adminReports.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                    {locale === 'vi' ? 'Chưa có báo lỗi nào.' : 'No reports submitted.'}
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: 10 }}>{adminReports.map(renderReportCard)}</div>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </AppShell>
  );
}
