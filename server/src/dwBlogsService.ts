import * as fs from 'node:fs';
import * as path from 'node:path';
import { ensureDataDirs, getDataDir } from './storage.js';

export type DwBlogSourceId = 'sudharmablog' | 'philologia-tibetica';

export interface DwBlogPost {
  id: string;
  sourceId: DwBlogSourceId;
  sourceName: string;
  title: string;
  url: string;
  publishedAt: string;
  excerpt: string;
  markdownContent: string;
}

export interface DwBlogsCache {
  updatedAt: string;
  posts: DwBlogPost[];
  errors?: { sourceId: DwBlogSourceId; message: string }[];
}

function getBlogsCachePath(): string {
  return path.join(getDataDir(), 'dw_blogs_cache.json');
}

export function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&mdash;/gi, '—')
    .replace(/&ndash;/gi, '–')
    .replace(/&lsquo;/gi, '‘')
    .replace(/&rsquo;/gi, '’')
    .replace(/&ldquo;/gi, '“')
    .replace(/&rdquo;/gi, '”')
    .replace(/&hellip;/gi, '…')
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : '';
    });
}

/**
 * Converts blog post HTML into clean academic Markdown preserving headings, italics (IAST/book titles),
 * bold, blockquotes, lists, Tibetan/Sanskrit/Tangut Unicode, and paragraph boundaries.
 */
export function htmlToAcademicMarkdown(html: string): string {
  let s = html
    .replace(/<(script|style|noscript|svg|nav|aside|form|iframe)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    // Preserve inline italics/emphasis & strong (vital for Sanskrit IAST & book titles!)
    .replace(/<(em|i)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _tag, inner) => {
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      return clean ? `*${clean}*` : '';
    })
    .replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, (_m, _tag, inner) => {
      const clean = inner.replace(/<[^>]+>/g, '').trim();
      return clean ? `**${clean}**` : '';
    })
    // Headings
    .replace(/<h1[^>]*>([\s\S]*?)<\/h1>/gi, '\n\n# $1\n\n')
    .replace(/<h2[^>]*>([\s\S]*?)<\/h2>/gi, '\n\n## $1\n\n')
    .replace(/<h3[^>]*>([\s\S]*?)<\/h3>/gi, '\n\n### $1\n\n')
    .replace(/<h4[^>]*>([\s\S]*?)<\/h4>/gi, '\n\n#### $1\n\n')
    // Blockquotes
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_m, inner) => {
      const cleaned = decodeHtmlEntities(inner.replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
      return cleaned ? `\n\n> ${cleaned}\n\n` : '';
    })
    // List items
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, (_m, inner) => {
      const cleaned = decodeHtmlEntities(inner.replace(/<[^>]+>/g, ' '))
        .replace(/\s+/g, ' ')
        .trim();
      return cleaned ? `\n- ${cleaned}\n` : '';
    })
    // Paragraph & break boundaries
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|section|article|figcaption)>/gi, '\n\n')
    .replace(/<(p|div|tr|section|article|figcaption)[^>]*>/gi, '\n\n')
    // Strip remaining tags
    .replace(/<[^>]+>/g, '');

  s = decodeHtmlEntities(s);

  const blocks = s
    .split(/\n{2,}/)
    .map((block) =>
      block
        .split('\n')
        .map((line) => line.replace(/[ \t]+/g, ' ').trim())
        .filter(Boolean)
        .join('\n')
        .trim(),
    )
    .filter((block) => block.length >= 2);

  return blocks.join('\n\n').trim();
}

function makeExcerpt(md: string, maxLen = 200): string {
  const plain = md
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s+/gm, '')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > maxLen ? `${plain.slice(0, maxLen).trim()}…` : plain;
}

function stripCdata(val: string): string {
  return val.replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim();
}

function extractXmlTag(itemXml: string, tag: string): string {
  const escaped = tag.replace(':', '\\:');
  const re = new RegExp(`<${escaped}[^>]*>([\\s\\S]*?)<\\/${escaped}>`, 'i');
  const m = itemXml.match(re);
  return m ? decodeHtmlEntities(stripCdata(m[1])) : '';
}

const FETCH_HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Safari/537.36',
  Accept: 'application/json, application/rss+xml, application/atom+xml, application/xml, text/xml, */*',
};

/**
 * Fetches posts from Sudharma Blog (WordPress.com).
 * Tries WordPress.com public REST API first, then falls back to RSS XML feed.
 */
async function fetchSudharmaPosts(page = 1, perPage = 25): Promise<DwBlogPost[]> {
  // Attempt 1: WordPress.com public REST API v1.1 (fast JSON with full HTML content)
  try {
    const apiUrl = `https://public-api.wordpress.com/rest/v1.1/sites/sudharmablog.wordpress.com/posts/?number=${perPage}&page=${page}`;
    const res = await fetch(apiUrl, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(15000) });
    if (res.ok) {
      const json = (await res.json()) as {
        posts?: Array<{
          ID?: number;
          title?: string;
          URL?: string;
          date?: string;
          content?: string;
          excerpt?: string;
        }>;
      };
      if (Array.isArray(json.posts) && json.posts.length > 0) {
        return json.posts
          .filter((p) => p.URL && p.title)
          .map((p) => {
            const title = decodeHtmlEntities(p.title || '').trim();
            const md = htmlToAcademicMarkdown(p.content || p.excerpt || '');
            return {
              id: `sudharma-${p.ID || Buffer.from(p.URL || title).toString('base64url').slice(0, 14)}`,
              sourceId: 'sudharmablog' as const,
              sourceName: 'Sudharma Blog',
              title,
              url: p.URL!,
              publishedAt: p.date || new Date().toISOString(),
              excerpt: makeExcerpt(md || htmlToAcademicMarkdown(p.excerpt || '')),
              markdownContent: md,
            };
          });
      }
    }
  } catch {
    // Fall through to RSS feed
  }

  // Attempt 2: WordPress Author RSS XML feed
  const rssUrl =
    page > 1
      ? `https://sudharmablog.wordpress.com/author/sudharmablog/feed/?paged=${page}`
      : 'https://sudharmablog.wordpress.com/author/sudharmablog/feed/';
  const rssRes = await fetch(rssUrl, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(15000) });
  if (!rssRes.ok) {
    throw new Error(`Sudharma Blog 回應 HTTP ${rssRes.status}`);
  }
  const xml = await rssRes.text();
  const items = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

  return items
    .map((itemXml, idx) => {
      const title = extractXmlTag(itemXml, 'title');
      const url = extractXmlTag(itemXml, 'link');
      const pubDate = extractXmlTag(itemXml, 'pubDate');
      const contentHtml =
        extractXmlTag(itemXml, 'content:encoded') || extractXmlTag(itemXml, 'description');
      const md = htmlToAcademicMarkdown(contentHtml);
      const parsedDate = pubDate ? new Date(pubDate).toISOString() : new Date().toISOString();
      return {
        id: `sudharma-rss-${page}-${idx}-${Buffer.from(url || title).toString('base64url').slice(0, 10)}`,
        sourceId: 'sudharmablog' as const,
        sourceName: 'Sudharma Blog',
        title: title || 'Untitled Post',
        url,
        publishedAt: parsedDate,
        excerpt: makeExcerpt(md),
        markdownContent: md,
      };
    })
    .filter((p) => Boolean(p.url));
}

/**
 * Fetches posts from Philologia Tibetica (Blogger / Blogspot).
 * Uses Blogger's official JSON feed endpoint (includes full HTML post content!).
 */
async function fetchPhilologiaTibeticaPosts(page = 1, perPage = 25): Promise<DwBlogPost[]> {
  const startIndex = (page - 1) * perPage + 1;
  const feedUrl = `https://philologia-tibetica.blogspot.com/feeds/posts/default?alt=json&max-results=${perPage}&start-index=${startIndex}`;

  const res = await fetch(feedUrl, { headers: FETCH_HEADERS, signal: AbortSignal.timeout(15000) });
  if (!res.ok) {
    throw new Error(`Philologia Tibetica 回應 HTTP ${res.status}`);
  }

  const json = (await res.json()) as {
    feed?: {
      entry?: Array<{
        id?: { $t?: string };
        title?: { $t?: string };
        published?: { $t?: string };
        content?: { $t?: string };
        summary?: { $t?: string };
        link?: Array<{ rel?: string; href?: string }>;
      }>;
    };
  };

  const entries = json.feed?.entry || [];
  return entries
    .map((entry, idx) => {
      const altLink = entry.link?.find((l) => l.rel === 'alternate')?.href || '';
      const title = decodeHtmlEntities(entry.title?.$t || 'Untitled Post').trim();
      const rawHtml = entry.content?.$t || entry.summary?.$t || '';
      const md = htmlToAcademicMarkdown(rawHtml);
      const rawId = entry.id?.$t || `${startIndex}-${idx}`;
      const shortId = rawId.match(/post-(\d+)/)?.[1] || Buffer.from(altLink || rawId).toString('base64url').slice(0, 12);

      return {
        id: `pt-${shortId}`,
        sourceId: 'philologia-tibetica' as const,
        sourceName: 'Philologia Tibetica',
        title,
        url: altLink,
        publishedAt: entry.published?.$t || new Date().toISOString(),
        excerpt: makeExcerpt(md),
        markdownContent: md,
      };
    })
    .filter((p) => Boolean(p.url));
}

export function getCachedDwBlogs(): DwBlogsCache | null {
  ensureDataDirs();
  const cachePath = getBlogsCachePath();
  if (!fs.existsSync(cachePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(cachePath, 'utf-8')) as DwBlogsCache;
  } catch {
    return null;
  }
}

function saveDwBlogsCache(cache: DwBlogsCache): void {
  ensureDataDirs();
  fs.writeFileSync(getBlogsCachePath(), JSON.stringify(cache, null, 2), 'utf-8');
}

export async function syncDwBlogs(options?: {
  page?: number;
  perPage?: number;
  source?: DwBlogSourceId | 'all';
  append?: boolean;
}): Promise<DwBlogsCache> {
  const page = options?.page || 1;
  const perPage = options?.perPage || 25;
  const source = options?.source || 'all';
  const errors: { sourceId: DwBlogSourceId; message: string }[] = [];
  const fetched: DwBlogPost[] = [];

  const tasks: Promise<void>[] = [];
  if (source === 'all' || source === 'sudharmablog') {
    tasks.push(
      fetchSudharmaPosts(page, perPage)
        .then((posts) => {
          fetched.push(...posts);
        })
        .catch((err) => {
          errors.push({
            sourceId: 'sudharmablog',
            message: err instanceof Error ? err.message : 'Sudharma Blog 同步失敗',
          });
        }),
    );
  }
  if (source === 'all' || source === 'philologia-tibetica') {
    tasks.push(
      fetchPhilologiaTibeticaPosts(page, perPage)
        .then((posts) => {
          fetched.push(...posts);
        })
        .catch((err) => {
          errors.push({
            sourceId: 'philologia-tibetica',
            message: err instanceof Error ? err.message : 'Philologia Tibetica 同步失敗',
          });
        }),
    );
  }

  await Promise.all(tasks);

  // Merge with existing cache when appending or if one source failed
  const existing = getCachedDwBlogs();
  const byUrl = new Map<string, DwBlogPost>();

  if (existing && (options?.append || errors.length > 0)) {
    for (const p of existing.posts) {
      byUrl.set(p.url, p);
    }
  }
  for (const p of fetched) {
    byUrl.set(p.url, p);
  }

  const mergedPosts = Array.from(byUrl.values()).sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt),
  );

  const cache: DwBlogsCache = {
    updatedAt: new Date().toISOString(),
    posts: mergedPosts,
    errors: errors.length > 0 ? errors : undefined,
  };

  if (mergedPosts.length > 0) {
    saveDwBlogsCache(cache);
  }

  return cache;
}
