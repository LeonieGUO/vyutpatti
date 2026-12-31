import { useCallback, useEffect, useMemo } from 'react';
import { useFieldState } from '../hooks/useReducerSetters';
import {
  BookOpen,
  CheckCircle2,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  fetchDwBlogs,
  importUrlDocument,
  prepareDwBlogTranslation,
  syncDwBlogsApi,
} from '../api';
import type {
  AppSettings,
  DocumentRecord,
  DwBlogPostSummary,
  DwBlogSourceId,
} from '../types';

interface DwBlogsViewProps {
  settings: AppSettings;
  onOpenTranslatedDoc: (docId: string) => void;
  onStartTranslatingDoc: (doc: DocumentRecord, translateAllSections?: boolean) => void;
  onOpenSettings: () => void;
}

export function DwBlogsView({
  settings,
  onOpenTranslatedDoc,
  onStartTranslatingDoc,
  onOpenSettings,
}: DwBlogsViewProps) {
  const [st, setters] = useFieldState({
    posts: [] as DwBlogPostSummary[], updatedAt: null as string | null,
    feedErrors: [] as { sourceId: DwBlogSourceId; message: string }[],
    loading: true, syncing: false, loadingMore: false, pageLoaded: 1,
    sourceFilter: 'all' as 'all' | DwBlogSourceId | 'translated', query: '',
    busyPostId: null as string | null, actionError: '', customUrl: '', fetchingCustomUrl: false,
  });
  const { posts, updatedAt, feedErrors, loading, syncing, loadingMore, pageLoaded, sourceFilter, query, busyPostId, actionError, customUrl, fetchingCustomUrl } = st;
  const { setPosts, setUpdatedAt, setFeedErrors, setLoading, setSyncing, setLoadingMore, setPageLoaded, setSourceFilter, setQuery, setBusyPostId, setActionError, setCustomUrl, setFetchingCustomUrl } = setters;

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setActionError('');
    try {
      const data = await fetchDwBlogs(false);
      setPosts(data.posts);
      setUpdatedAt(data.updatedAt);
      setFeedErrors(data.errors || []);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '無法讀取 DW\'s Blogs 文章列表。');
    } finally {
      setLoading(false);
    }
  }, [setActionError, setFeedErrors, setLoading, setPosts, setUpdatedAt]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleSyncLatest = async () => {
    setSyncing(true);
    setActionError('');
    try {
      const data = await syncDwBlogsApi({ page: 1, perPage: 25, source: 'all', append: true });
      setPosts(data.posts);
      setUpdatedAt(data.updatedAt);
      setFeedErrors(data.errors || []);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '同步失敗。');
    } finally {
      setSyncing(false);
    }
  };

  const handleLoadMore = async () => {
    const nextPage = pageLoaded + 1;
    setLoadingMore(true);
    setActionError('');
    try {
      const data = await syncDwBlogsApi({
        page: nextPage,
        perPage: 25,
        source:
          sourceFilter === 'sudharmablog' || sourceFilter === 'philologia-tibetica'
            ? sourceFilter
            : 'all',
        append: true,
      });
      setPosts(data.posts);
      setUpdatedAt(data.updatedAt);
      setFeedErrors(data.errors || []);
      setPageLoaded(nextPage);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '載入更多舊文失敗。');
    } finally {
      setLoadingMore(false);
    }
  };

  const handleTranslatePost = async (post: DwBlogPostSummary) => {
    if (post.existingDocId && post.remainingSections === 0 && post.translatedParagraphCount > 0) {
      onOpenTranslatedDoc(post.existingDocId);
      return;
    }

    setBusyPostId(post.id);
    setActionError('');
    try {
      const { document, alreadyExists } = await prepareDwBlogTranslation(post.id);
      const hasRemaining =
        (document.textQueue?.remainingSections?.length ??
          document.textQueue?.remainingCount ??
          0) > 0;

      if (alreadyExists && !hasRemaining && document.paragraphs.length > 0) {
        onOpenTranslatedDoc(document.id);
      } else {
        onStartTranslatingDoc(document, true);
      }
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '啟動翻譯失敗。');
    } finally {
      setBusyPostId(null);
    }
  };

  const handleCustomUrlTranslate = async () => {
    const raw = customUrl.trim();
    if (!raw) return;
    const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    setFetchingCustomUrl(true);
    setActionError('');
    try {
      const doc = await importUrlDocument({
        url: normalized,
        domain: 'buddhist_philology',
        folderId: 'folder-advisor-blogs',
      });
      setCustomUrl('');
      onStartTranslatingDoc(doc, true);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : '網址擷取失敗。');
    } finally {
      setFetchingCustomUrl(false);
    }
  };

  const filteredPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((p) => {
      if (sourceFilter === 'sudharmablog' && p.sourceId !== 'sudharmablog') return false;
      if (sourceFilter === 'philologia-tibetica' && p.sourceId !== 'philologia-tibetica') {
        return false;
      }
      if (sourceFilter === 'translated' && !p.existingDocId) return false;
      if (q) {
        return (
          p.title.toLowerCase().includes(q) ||
          p.excerpt.toLowerCase().includes(q) ||
          p.sourceName.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [posts, query, sourceFilter]);

  const translatedCount = posts.filter((p) => Boolean(p.existingDocId)).length;

  return (
    <div className="max-w-[920px] mx-auto space-y-5 pb-20">
      {/* Header Banner */}
      <div
        className="glass-panel rounded-2xl border p-5 sm:p-6 space-y-4"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
          boxShadow: 'var(--shadow-card)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-xs font-medium" style={{ color: 'var(--accent)' }}>
              <Globe className="w-4 h-4" />
              <span>DW&apos;s Blogs · 自動擷取與繁體中文雙語翻譯</span>
            </div>
            <h1
              className="text-2xl sm:text-3xl font-semibold m-0 vyutpatti-hero-title"
              style={{ fontFamily: 'var(--font-editorial)' }}
            >
              DW&apos;s Blogs 中文雙語精讀
            </h1>
            <p className="text-xs sm:text-sm leading-relaxed m-0 max-w-2xl" style={{ color: 'var(--text-secondary)' }}>
              直接同步 <strong>Sudharma Blog</strong> 與 <strong>Philologia Tibetica</strong> 文章。點選任一篇即可一鍵擷取全文、自動歸檔進「DW&apos;s Blogs」資料夾，並由 Gemini 逐段生成「一段原文、一段繁體中文」精讀與助教解析。
            </p>
          </div>

          <button
            type="button"
            disabled={syncing}
            onClick={() => void handleSyncLatest()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition hover:opacity-90 disabled:opacity-50 shrink-0"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? '正在同步文章…' : '同步最新文章'}</span>
          </button>
        </div>

        {/* Direct Links & Custom Post URL Fetch Bar */}
        <div
          className="pt-3 border-t flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="flex-1 flex items-center gap-2 px-3 py-1.5 rounded-full border"
            style={{
              backgroundColor: 'var(--bg-elevated)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <Link2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
            <input
              type="url"
              value={customUrl}
              onChange={(e) => setCustomUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void handleCustomUrlTranslate();
              }}
              placeholder="或貼上任意一篇 DW 博客文章網址，立即抓取並翻譯成繁中…"
              className="flex-1 bg-transparent text-xs focus:outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
            <button
              type="button"
              disabled={fetchingCustomUrl || !customUrl.trim()}
              onClick={() => void handleCustomUrlTranslate()}
              className="px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer disabled:opacity-40 shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              {fetchingCustomUrl ? '擷取中…' : '立即翻譯'}
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <a
              href="https://sudharmablog.wordpress.com/author/sudharmablog/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-[11px] no-underline hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <span>Sudharma 原站</span>
              <ExternalLink className="w-3 h-3" />
            </a>
            <a
              href="https://philologia-tibetica.blogspot.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border text-[11px] no-underline hover:opacity-85"
              style={{
                backgroundColor: 'var(--bg-subtle)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <span>Philologia Tibetica 原站</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      </div>

      {/* API Key Notice */}
      {settings.hasApiKey === false && (
        <div
          className="glass-panel rounded-2xl border px-4 py-3 text-xs flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--accent-soft)',
            borderColor: 'rgba(231, 201, 138, 0.35)',
            color: 'var(--accent)',
          }}
        >
          <span>提醒：請先設定您的 Gemini API Key，即可一鍵將 DW&apos;s Blogs 文章自動翻譯成繁體中文對照。</span>
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-3.5 py-1.5 rounded-full font-semibold shrink-0 cursor-pointer"
            style={{ backgroundColor: 'var(--cta-bg)', color: 'var(--cta-fg)' }}
          >
            設定 API Key
          </button>
        </div>
      )}

      {/* Filter & Search Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap items-center p-1 rounded-full border text-xs gap-1"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {(
            [
              { id: 'all', label: `全部 (${posts.length})` },
              {
                id: 'sudharmablog',
                label: `Sudharma Blog (${posts.filter((p) => p.sourceId === 'sudharmablog').length})`,
              },
              {
                id: 'philologia-tibetica',
                label: `Philologia Tibetica (${posts.filter((p) => p.sourceId === 'philologia-tibetica').length})`,
              },
              { id: 'translated', label: `已翻譯 (${translatedCount})` },
            ] as const
          ).map((item) => {
            const active = sourceFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSourceFilter(item.id)}
                className="px-3 py-1 rounded-full font-medium transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--cta-bg)' : 'transparent',
                  color: active ? 'var(--cta-fg)' : 'var(--text-muted)',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>

        <div
          className="flex items-center gap-2 px-3 py-1.5 rounded-full border min-w-[220px]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-strong)',
          }}
        >
          <Search className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜尋博客文章標題或關鍵字…"
            className="flex-1 bg-transparent text-xs focus:outline-none"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>
      </div>

      {/* Feed Sync Warnings / Errors */}
      {(feedErrors.length > 0 || actionError) && (
        <div
          className="rounded-xl border px-4 py-3 text-xs space-y-1"
          style={{
            backgroundColor: 'var(--gold-soft)',
            borderColor: 'rgba(251, 191, 36, 0.35)',
            color: 'var(--gold)',
          }}
        >
          {actionError && <div>{actionError}</div>}
          {feedErrors.map((e, idx) => (
            <div key={idx}>
              {e.sourceId === 'sudharmablog' ? 'Sudharma Blog' : 'Philologia Tibetica'} 同步提示：{e.message}
            </div>
          ))}
        </div>
      )}

      {/* Posts List */}
      {loading ? (
        <div
          className="glass-panel rounded-2xl border p-12 flex flex-col items-center justify-center gap-3 text-xs"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-muted)',
          }}
        >
          <Loader2 className="w-6 h-6 animate-spin" style={{ color: 'var(--accent)' }} />
          <span>正在同步 Sudharma Blog 與 Philologia Tibetica 文章列表…</span>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div
          className="glass-panel rounded-2xl border p-10 text-center space-y-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <p className="text-sm m-0" style={{ color: 'var(--text-secondary)' }}>
            {posts.length === 0
              ? '尚未抓取到文章列表，請確認本機網路連線並點擊右上角「同步最新文章」，或直接貼上文章網址翻譯。'
              : '沒有符合目前篩選或搜尋條件的文章。'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPosts.map((post) => {
            const isFullyTranslated =
              Boolean(post.existingDocId) &&
              post.remainingSections === 0 &&
              post.translatedParagraphCount > 0;
            const isPartial = Boolean(post.existingDocId) && !isFullyTranslated;
            const isBusy = busyPostId === post.id;
            const dateStr = post.publishedAt
              ? new Date(post.publishedAt).toLocaleDateString('zh-Hant', {
                  year: 'numeric',
                  month: '2-digit',
                  day: '2-digit',
                })
              : '';

            return (
              <article
                key={post.id}
                className="glass-panel rounded-2xl border p-4 sm:p-5 transition hover:border-[rgba(231,201,138,0.35)]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: isFullyTranslated
                    ? 'rgba(52, 211, 153, 0.25)'
                    : 'var(--border-subtle)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1.5 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <span
                        className="px-2 py-0.5 rounded-full font-medium"
                        style={{
                          backgroundColor:
                            post.sourceId === 'sudharmablog'
                              ? 'var(--accent-soft)'
                              : 'rgba(129, 140, 248, 0.14)',
                          color:
                            post.sourceId === 'sudharmablog' ? 'var(--accent)' : '#a5b4fc',
                        }}
                      >
                        {post.sourceName}
                      </span>
                      {dateStr && (
                        <span className="font-mono" style={{ color: 'var(--text-muted)' }}>
                          {dateStr}
                        </span>
                      )}
                      {isFullyTranslated && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium"
                          style={{
                            backgroundColor: 'rgba(52, 211, 153, 0.12)',
                            color: 'var(--emerald)',
                          }}
                        >
                          <CheckCircle2 className="w-3 h-3" />
                          已譯成繁中 · {post.translatedParagraphCount} 段
                        </span>
                      )}
                      {isPartial && (
                        <span
                          className="px-2 py-0.5 rounded-full font-medium"
                          style={{ backgroundColor: 'var(--gold-soft)', color: 'var(--gold)' }}
                        >
                          尚餘 {post.remainingSections} 節待譯
                        </span>
                      )}
                    </div>

                    <h2
                      className="text-base sm:text-lg font-semibold leading-snug m-0 script-safe"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {post.title}
                    </h2>

                    {post.excerpt && (
                      <p
                        className="text-xs sm:text-[13px] leading-relaxed m-0 line-clamp-2 script-safe"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {post.excerpt}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0 sm:pt-1">
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-full border hover:opacity-80 transition"
                      style={{
                        backgroundColor: 'var(--bg-subtle)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                      title="在新分頁查看原文博客"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleTranslatePost(post)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold cursor-pointer transition hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                      style={
                        isFullyTranslated
                          ? {
                              backgroundColor: 'rgba(52, 211, 153, 0.14)',
                              color: 'var(--emerald)',
                              border: '1px solid rgba(52, 211, 153, 0.32)',
                            }
                          : {
                              backgroundColor: 'var(--cta-bg)',
                              color: 'var(--cta-fg)',
                            }
                      }
                    >
                      {isBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : isFullyTranslated ? (
                        <BookOpen className="w-3.5 h-3.5" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {isBusy
                          ? '準備全文中…'
                          : isFullyTranslated
                            ? '打開雙語對讀'
                            : isPartial
                              ? '繼續翻譯剩餘段'
                              : '一鍵翻譯成繁中'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}

          {/* Pagination & Cache timestamp */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {updatedAt
                ? `最近同步：${new Date(updatedAt).toLocaleString('zh-Hant')} · 已快取 ${posts.length} 篇文章`
                : ''}
            </span>
            <button
              type="button"
              disabled={loadingMore}
              onClick={() => void handleLoadMore()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-medium cursor-pointer hover:opacity-85 disabled:opacity-50"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-strong)',
                color: 'var(--text-primary)',
              }}
            >
              {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>{loadingMore ? '正在載入更早文章…' : `載入更早的博客文章（第 ${pageLoaded + 1} 頁）`}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
