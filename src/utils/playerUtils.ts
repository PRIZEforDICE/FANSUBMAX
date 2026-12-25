import type { VideoItem } from '../types/fansub';
import type { SubtitleCue } from './subtitleUtils';

/**
 * Formats seconds into clean Netflix-style playback time (M:SS or H:MM:SS).
 */
export function formatPlayerTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const totalSeconds = Math.floor(seconds);
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;

  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Formats remaining time as "-M:SS" or "-H:MM:SS" for the Netflix scrubber bar.
 */
export function formatRemainingTime(currentTime: number, duration: number): string {
  if (!Number.isFinite(duration) || duration <= 0) return '0:00';
  const safeCurrent = Number.isFinite(currentTime) && currentTime > 0 ? currentTime : 0;
  const remaining = Math.max(0, duration - safeCurrent);
  return `-${formatPlayerTime(remaining)}`;
}

/**
 * Clamps a seek position safely within [0, duration].
 */
export function clampSeekTime(seconds: number, duration: number): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0;
  if (!Number.isFinite(duration) || duration <= 0) return seconds;
  return Math.min(duration, Math.max(0, seconds));
}

/**
 * Normalizes a pointer coordinate to a [0, 1] ratio along the seek bar,
 * accounting for 90-degree CSS rotated landscape fullscreen on mobile.
 */
export function calculateScrubRatio(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number },
  isRotated: boolean
): number {
  const raw = isRotated
    ? (clientY - rect.top) / Math.max(1, rect.height)
    : (clientX - rect.left) / Math.max(1, rect.width);
  if (!Number.isFinite(raw)) return 0;
  return Math.min(1, Math.max(0, raw));
}

/**
 * Finds the active subtitle text for a given playback time,
 * handling exact cue handoffs and stacked simultaneous cues.
 */
export function findActiveSubtitleCue(cues: SubtitleCue[], timeSeconds: number): string {
  if (cues.length === 0 || !Number.isFinite(timeSeconds)) return '';
  const matches = cues.filter((cue) => timeSeconds >= cue.start && timeSeconds < cue.end);
  if (matches.length === 0) return '';
  return Array.from(new Set(matches.map((m) => m.text))).join('\n');
}

/**
 * Selects the next video in the library to mimic Netflix's "Up Next" flow.
 * Prefers the next video within the same primary category when available.
 */
export function getNextVideoInLibrary(
  videos: VideoItem[],
  currentVideoId: string
): VideoItem | null {
  if (videos.length <= 1) return null;
  const current = videos.find((v) => v.id === currentVideoId);
  if (!current) return videos[0] ?? null;

  const sameCategory = videos.filter(
    (v) => v.id !== current.id && (v.category === current.category || v.categories.includes(current.category))
  );
  if (sameCategory.length > 0) {
    const orderedIds = videos.map((v) => v.id);
    const currentIdx = orderedIds.indexOf(current.id);
    const afterCurrent = sameCategory.find((v) => orderedIds.indexOf(v.id) > currentIdx);
    return afterCurrent ?? sameCategory[0];
  }

  const currentIdx = videos.findIndex((v) => v.id === currentVideoId);
  return videos[(currentIdx + 1) % videos.length] ?? null;
}

/**
 * Determines whether the floating "Up Next" card should be visible.
 */
export function shouldShowNextVideoPrompt(
  currentTime: number,
  duration: number,
  hasNextVideo: boolean,
  dismissed: boolean
): boolean {
  if (!hasNextVideo || dismissed) return false;
  if (!Number.isFinite(duration) || duration <= 0) return false;
  if (!Number.isFinite(currentTime) || currentTime < 0) return false;

  const threshold = duration >= 60 ? 12 : Math.min(8, duration * 0.2);
  return currentTime >= Math.max(0, duration - threshold);
}

/**
 * Returns a clean truncated single-line preview for the scrubber hover tooltip.
 */
export function formatHoverCuePreview(text: string, maxLength = 48): string {
  const singleLine = text.replace(/\s+/g, ' ').trim();
  if (!singleLine) return '';
  if (singleLine.length <= maxLength) return singleLine;
  return `${singleLine.slice(0, maxLength - 1).trimEnd()}…`;
}
