import type { RequestHandler, Response } from 'express';
import type multer from 'multer';
import { decodeHtmlEntities, htmlToAcademicMarkdown } from '../dwBlogsService.js';
import type { createLoginRateLimiter } from '../security.js';

export interface RouteContext {
  port: number;
  bindHost: string;
  isLoopbackBind: boolean;
  isCloudRun: boolean;
  appVersion: string;
  serverStartedAtMs: number;
  upload: multer.Multer;
  requireLocalHostAdmin: RequestHandler;
  loginRateLimiter: ReturnType<typeof createLoginRateLimiter>;
}

export function initSse(res: Response): void {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();
}

export function sendSse(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
}

export function extractArticleFromHtml(html: string): { title?: string; text: string } {
  const titleMatch =
    html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
    html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeHtmlEntities(titleMatch[1]).replace(/\s+/g, ' ').trim() : undefined;

  // Prefer <article>, WordPress entry-content, Blogspot post-body, or <main>
  const containerMatch =
    html.match(
      /<div[^>]+class=["'][^"']*(?:entry-content|post-body)[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*(?:<footer|<div[^>]+class=["'][^"']*(?:post-footer|sharedaddy|entry-footer))/i,
    ) ||
    html.match(/<article[^>]*>([\s\S]*?)<\/article>/i) ||
    html.match(/<main[^>]*>([\s\S]*?)<\/main>/i) ||
    html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);

  const body = containerMatch ? containerMatch[1] : html;
  return { title, text: htmlToAcademicMarkdown(body) };
}
