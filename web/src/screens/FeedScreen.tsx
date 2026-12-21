import { useEffect, useState, type FormEvent } from 'react';
import {
  approvePost,
  createPost,
  createPostComment,
  listFeed,
  listPendingPosts,
  listPostComments,
  togglePostLike,
} from '../api';
import { AppShell, ErrorNotice } from '../components/Layout';
import { useApp } from '../context';
import { useI18n } from '../i18n';
import { Link } from '../router';
import type { Post, PostComment } from '../types';

export function FeedScreen() {
  const { me, authLoading } = useApp();
  const { locale } = useI18n();

  const [posts, setPosts] = useState<Post[]>([]);
  const [pendingPosts, setPendingPosts] = useState<Post[]>([]);
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostComment[]>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [postText, setPostText] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const role = me?.role ?? 'member';
  const isAdmin = role === 'admin';
  const isBusiness = role === 'business';
  const isMember = role === 'member';

  const loadAll = async () => {
    if (!me) return;
    setLoading(true);
    setError(null);
    try {
      const [feedRes, pendingRes] = await Promise.all([
        listFeed(),
        isAdmin ? listPendingPosts() : Promise.resolve({ posts: [] }),
      ]);
      setPosts(feedRes.posts ?? []);
      setPendingPosts(pendingRes.posts ?? []);
    } catch {
      setError(locale === 'vi' ? 'Không thể tải bảng tin.' : 'Could not load feed.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id, isAdmin]);

  const handleCreatePost = async (e: FormEvent) => {
    e.preventDefault();
    if (!me || !postText.trim()) return;
    setSubmitting(true);
    setError(null);
    setNotice(null);
    const kind = isBusiness ? 'promotion' : 'moment';
    try {
      const created = await createPost(kind, postText.trim());
      setPostText('');
      if (created.status === 'approved') {
        setPosts((prev) => [{ ...created, like_count: 0, comment_count: 0, liked_by_me: false }, ...prev]);
        setNotice(locale === 'vi' ? 'Đã đăng khoảnh khắc.' : 'Moment published.');
      } else {
        setNotice(
          locale === 'vi'
            ? 'Bài quảng bá đã gửi và đang chờ Admin duyệt.'
            : 'Promotion submitted and awaiting admin approval.',
        );
      }
    } catch {
      setError(locale === 'vi' ? 'Không thể đăng bài viết.' : 'Could not create post.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (postId: string) => {
    setError(null);
    try {
      await approvePost(postId);
      const approved = pendingPosts.find((p) => p.id === postId);
      setPendingPosts((prev) => prev.filter((p) => p.id !== postId));
      if (approved) {
        setPosts((prev) => [
          { ...approved, status: 'approved', like_count: 0, comment_count: 0, liked_by_me: false },
          ...prev,
        ]);
      }
    } catch {
      setError(locale === 'vi' ? 'Không thể duyệt bài viết.' : 'Could not approve promotion.');
    }
  };

  const handleToggleLike = async (postId: string) => {
    try {
      await togglePostLike(postId);
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const liked = !p.liked_by_me;
          const count = Math.max(0, (p.like_count ?? 0) + (liked ? 1 : -1));
          return { ...p, liked_by_me: liked, like_count: count };
        }),
      );
    } catch {
      setError(locale === 'vi' ? 'Không thể cập nhật lượt thích.' : 'Could not toggle like.');
    }
  };

  const handleToggleComments = async (postId: string) => {
    const nextOpen = !openComments[postId];
    setOpenComments((prev) => ({ ...prev, [postId]: nextOpen }));
    if (nextOpen && !commentsByPost[postId]) {
      try {
        const res = await listPostComments(postId);
        setCommentsByPost((prev) => ({ ...prev, [postId]: res.comments ?? [] }));
      } catch {
        setError(locale === 'vi' ? 'Không thể tải bình luận.' : 'Could not load comments.');
      }
    }
  };

  const handleAddComment = async (e: FormEvent, postId: string) => {
    e.preventDefault();
    const text = (commentDrafts[postId] ?? '').trim();
    if (!text) return;
    try {
      const created = await createPostComment(postId, text);
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: [...(prev[postId] ?? []), created],
      }));
      setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comment_count: (p.comment_count ?? 0) + 1 } : p,
        ),
      );
    } catch {
      setError(locale === 'vi' ? 'Không thể gửi bình luận.' : 'Could not post comment.');
    }
  };

  return (
    <AppShell activeTab="feed">
      <main style={{ maxWidth: 820, margin: '0 auto', padding: '28px 20px 64px' }}>
        <h1 className="font-display" style={{ margin: 0, fontSize: 36 }}>
          {locale === 'vi' ? 'Bài viết cộng đồng' : 'Community Feed'}
        </h1>
        <p style={{ margin: '8px 0 24px', color: 'var(--text-muted)' }}>
          {locale === 'vi'
            ? 'Chia sẻ khoảnh khắc du lịch, xem ưu đãi đã được duyệt từ doanh nghiệp, thích và bình luận.'
            : 'Share travel moments, browse admin-approved business promotions, and like or comment.'}
        </p>

        {authLoading ? (
          <div className="skeleton" style={{ height: 140, borderRadius: 16 }} />
        ) : !me ? (
          <section className="v3-card">
            <p style={{ margin: '0 0 12px' }}>
              {locale === 'vi' ? 'Vui lòng đăng nhập để xem và đăng bài viết.' : 'Please sign in to view and post.'}
            </p>
            <Link to="/signin?next=/feed" className="btn-primary">
              {locale === 'vi' ? 'Đăng nhập' : 'Sign in'}
            </Link>
          </section>
        ) : (
          <>
            {(isMember || isBusiness) && (
              <section className="v3-card" style={{ marginBottom: 20 }}>
                <h2 className="h2" style={{ marginBottom: 10 }}>
                  {isBusiness
                    ? locale === 'vi'
                      ? 'Đăng bài quảng bá (Doanh nghiệp)'
                      : 'Submit promotion (Business)'
                    : locale === 'vi'
                      ? 'Chia sẻ khoảnh khắc'
                      : 'Share a travel moment'}
                </h2>
                <form onSubmit={(e) => void handleCreatePost(e)} style={{ display: 'grid', gap: 10 }}>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={postText}
                    onChange={(e) => setPostText(e.target.value)}
                    placeholder={
                      isBusiness
                        ? locale === 'vi'
                          ? 'Nhập nội dung ưu đãi (sẽ hiển thị sau khi Admin duyệt)...'
                          : 'Describe your promotion (visible after admin approval)...'
                        : locale === 'vi'
                          ? 'Hôm nay bạn vừa ghé đâu tại Sài Gòn?'
                          : 'Share a highlight from your Saigon trip...'
                    }
                    style={{
                      border: '1px solid var(--control-border)',
                      borderRadius: 12,
                      padding: 12,
                      fontFamily: 'inherit',
                      fontSize: 15,
                    }}
                  />
                  <div>
                    <button type="submit" className="btn-primary" disabled={submitting || !postText.trim()}>
                      {submitting
                        ? '...'
                        : isBusiness
                          ? locale === 'vi'
                            ? 'Gửi duyệt'
                            : 'Submit for approval'
                          : locale === 'vi'
                            ? 'Đăng bài'
                            : 'Publish'}
                    </button>
                  </div>
                </form>
                {notice && (
                  <p role="status" style={{ margin: '10px 0 0', color: 'var(--green)', fontWeight: 600 }}>
                    {notice}
                  </p>
                )}
              </section>
            )}

            {error && (
              <div style={{ marginBottom: 16 }}>
                <ErrorNotice message={error} onRetry={() => void loadAll()} />
              </div>
            )}

            {isAdmin && (
              <section className="v3-card" style={{ marginBottom: 20 }}>
                <h2 className="h2" style={{ marginBottom: 12 }}>
                  {locale === 'vi' ? 'Bài quảng bá chờ duyệt (Admin)' : 'Pending promotions (Admin)'} (
                  {pendingPosts.length})
                </h2>
                {pendingPosts.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                    {locale === 'vi' ? 'Không có bài quảng bá nào đang chờ duyệt.' : 'No pending promotions.'}
                  </p>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {pendingPosts.map((p) => (
                      <div
                        key={p.id}
                        style={{
                          padding: 14,
                          borderRadius: 12,
                          border: '1px solid var(--line)',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 12,
                        }}
                      >
                        <div>
                          <span className="kind-tag" style={{ marginBottom: 6 }}>
                            {locale === 'vi' ? 'Chờ duyệt' : 'Pending promotion'}
                          </span>
                          <p style={{ margin: '6px 0 0' }}>{p.text}</p>
                        </div>
                        <button
                          type="button"
                          className="btn-primary btn-primary-sm"
                          onClick={() => void handleApprove(p.id)}
                        >
                          {locale === 'vi' ? 'Duyệt' : 'Approve'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            )}

            <section style={{ display: 'grid', gap: 14 }}>
              {loading ? (
                <div className="skeleton" style={{ height: 120, borderRadius: 16 }} />
              ) : posts.length === 0 ? (
                <div className="v3-card">
                  <p style={{ margin: 0, color: 'var(--text-muted)' }}>
                    {locale === 'vi' ? 'Chưa có bài viết nào.' : 'No posts yet.'}
                  </p>
                </div>
              ) : (
                posts.map((post) => {
                  const isOpen = !!openComments[post.id];
                  const comments = commentsByPost[post.id] ?? [];
                  return (
                    <article key={post.id} className="v3-card">
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <span className="kind-tag">
                          {post.kind === 'promotion'
                            ? locale === 'vi'
                              ? 'Ưu đãi doanh nghiệp'
                              : 'Promoted'
                            : locale === 'vi'
                              ? 'Khoảnh khắc'
                              : 'Moment'}
                        </span>
                      </div>
                      <p style={{ margin: '10px 0 14px', fontSize: 15, lineHeight: 1.55 }}>{post.text}</p>
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ width: 'auto', minHeight: 38, padding: '0 14px' }}
                          onClick={() => void handleToggleLike(post.id)}
                        >
                          {post.liked_by_me ? '♥' : '♡'} {post.like_count ?? 0}{' '}
                          {locale === 'vi' ? 'Thích' : 'Like'}
                        </button>
                        <button
                          type="button"
                          className="btn-outline"
                          style={{ width: 'auto', minHeight: 38, padding: '0 14px' }}
                          onClick={() => void handleToggleComments(post.id)}
                        >
                          {post.comment_count ?? comments.length}{' '}
                          {locale === 'vi' ? 'Bình luận' : 'Comments'}
                        </button>
                      </div>

                      {isOpen && (
                        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
                          {comments.map((c) => (
                            <p
                              key={c.id}
                              style={{
                                margin: '0 0 8px',
                                padding: '8px 12px',
                                borderRadius: 10,
                                background: 'var(--bg)',
                                fontSize: 14,
                              }}
                            >
                              {c.text}
                            </p>
                          ))}
                          <form
                            onSubmit={(e) => void handleAddComment(e, post.id)}
                            style={{ display: 'flex', gap: 8, marginTop: 10 }}
                          >
                            <input
                              type="text"
                              maxLength={500}
                              value={commentDrafts[post.id] ?? ''}
                              onChange={(e) =>
                                setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                              }
                              placeholder={locale === 'vi' ? 'Viết bình luận...' : 'Add a comment...'}
                              style={{
                                flex: 1,
                                minHeight: 40,
                                border: '1px solid var(--control-border)',
                                borderRadius: 10,
                                padding: '0 12px',
                              }}
                            />
                            <button
                              type="submit"
                              className="btn-primary btn-primary-sm"
                              style={{ minHeight: 40, padding: '0 14px' }}
                            >
                              {locale === 'vi' ? 'Gửi' : 'Send'}
                            </button>
                          </form>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </section>
          </>
        )}
      </main>
    </AppShell>
  );
}
