import type { VideoItem } from '../types/fansub';

const RESERVED_PREFIXES = ['/admin', '/api', '/assets', '/media'];

/**
 * Converts a video title into a clean, readable URL path slug.
 * Keeps ASCII alphanumerics and Thai Unicode letters/marks while collapsing
 * punctuation, brackets, ellipses, and whitespace into single hyphens.
 */
export function slugifyVideoTitle(title: string, maxLength = 96): string {
  const normalized = title
    .normalize('NFKC')
    .trim()
    .toLowerCase()
    .replace(/['"`’‘“”]/g, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  if (!normalized) return '';
  if (normalized.length <= maxLength) return normalized;

  const sliced = normalized.slice(0, maxLength);
  const lastHyphen = sliced.lastIndexOf('-');
  return (lastHyphen > 24 ? sliced.slice(0, lastHyphen) : sliced).replace(/-+$/g, '');
}

/**
 * Returns the canonical slug for a video based on its title (with safe fallback).
 */
export function getVideoSlug(video: Pick<VideoItem, 'id' | 'title' | 'titleTh'>): string {
  return slugifyVideoTitle(video.title) || slugifyVideoTitle(video.titleTh ?? '') || video.id;
}

export type AppRoute =
  | { kind: 'home' }
  | { kind: 'admin' }
  | { kind: 'detail'; slug: string }
  | { kind: 'watch'; slug: string };

function decodeSlugSegment(rawSegment: string): string {
  try {
    return decodeURIComponent(rawSegment);
  } catch {
    return rawSegment;
  }
}

/**
 * Returns the full path segment ("/<slug>") for a video detail page.
 */
export function getVideoDetailPath(video: Pick<VideoItem, 'id' | 'title' | 'titleTh'>): string {
  return `/${getVideoSlug(video)}`;
}

/**
 * Returns the canonical watch path ("/<slug>/watch") for a dedicated video player page.
 */
export function getVideoWatchPath(video: Pick<VideoItem, 'id' | 'title' | 'titleTh'>): string {
  return `/${getVideoSlug(video)}/watch`;
}

/**
 * Returns true if the pathname belongs to app chrome/admin/static routes rather than a video route.
 */
export function isReservedPath(pathname: string): boolean {
  const clean = pathname.trim().replace(/\/+$/, '') || '/';
  if (clean === '/') return true;
  return RESERVED_PREFIXES.some((prefix) => clean === prefix || clean.startsWith(`${prefix}/`));
}

/**
 * Parses a URL pathname into a structured app route:
 * - "/" -> home
 * - "/admin" -> admin
 * - "/<slug>/watch" or "/watch/<slug>" -> watch
 * - "/<slug>" -> detail
 */
export function parseAppRoute(pathname: string): AppRoute {
  const clean = pathname.trim().replace(/\/+$/, '') || '/';
  if (clean === '/') return { kind: 'home' };
  if (clean === '/admin' || clean.startsWith('/admin/')) return { kind: 'admin' };
  if (isReservedPath(clean)) return { kind: 'home' };

  const segments = clean.replace(/^\/+/, '').split('/').filter(Boolean);
  if (segments.length === 0) return { kind: 'home' };

  if (segments.length >= 2 && segments[1].toLowerCase() === 'watch') {
    return { kind: 'watch', slug: decodeSlugSegment(segments[0]) };
  }

  if (segments.length >= 2 && segments[0].toLowerCase() === 'watch') {
    return { kind: 'watch', slug: decodeSlugSegment(segments[1]) };
  }

  return { kind: 'detail', slug: decodeSlugSegment(segments[0]) };
}

/**
 * Resolves a video from a decoded slug (canonical title slug, Thai title slug, or ID fallback).
 */
export function findVideoBySlug(videos: VideoItem[], slug: string): VideoItem | null {
  const target = decodeSlugSegment(slug).trim().toLowerCase();
  if (!target) return null;

  // 1. Exact canonical slug match
  const bySlug = videos.find((v) => getVideoSlug(v).toLowerCase() === target);
  if (bySlug) return bySlug;

  // 2. Alternate Thai title slug match (if different)
  const byThaiSlug = videos.find(
    (v) => v.titleTh && slugifyVideoTitle(v.titleTh).toLowerCase() === target
  );
  if (byThaiSlug) return byThaiSlug;

  // 3. Direct ID match fallback
  const byId = videos.find((v) => v.id.toLowerCase() === target);
  return byId ?? null;
}

/**
 * Resolves a video from a URL pathname (e.g. "/fan-engsub-dice-birthday-but-with-diamond").
 * Handles URL-encoded Unicode slugs (such as Thai titles) and duplicate slug fallback via ID.
 */
export function findVideoByPath(videos: VideoItem[], pathname: string): VideoItem | null {
  const route = parseAppRoute(pathname);
  if (route.kind !== 'detail' && route.kind !== 'watch') return null;
  return findVideoBySlug(videos, route.slug);
}
