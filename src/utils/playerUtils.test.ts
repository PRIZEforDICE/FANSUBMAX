import test from 'node:test';
import assert from 'node:assert/strict';
import type { VideoItem } from '../types/fansub';
import {
  calculateScrubRatio,
  clampSeekTime,
  findActiveSubtitleCue,
  formatHoverCuePreview,
  formatPlayerTime,
  formatRemainingTime,
  getNextVideoInLibrary,
  shouldShowNextVideoPrompt,
} from './playerUtils';

function makeVideo(id: string, category: string): VideoItem {
  return {
    id,
    title: `Video ${id}`,
    description: 'Desc',
    thumbnailUrl: '/thumb.jpg',
    videoUrl: '/video.mp4',
    sourceType: 'mp4',
    releaseYear: 2026,
    releaseDate: '2026-01-01',
    durationLabel: '3:00',
    durationSeconds: 180,
    category,
    categories: [category],
    subtitles: [],
    originalCredit: 'DICE',
    translatorCredit: 'PRIZE FOR DICE',
    isFansubOriginal: true,
    isHero: false,
    isFeatured: false,
    isNew: false,
    status: 'published',
    publishAt: '2026-01-01T00:00:00.000Z',
    displayOrder: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

test('formatPlayerTime handles sub-minute, minutes, hours, and invalid inputs', () => {
  assert.equal(formatPlayerTime(-5), '0:00');
  assert.equal(formatPlayerTime(Number.NaN), '0:00');
  assert.equal(formatPlayerTime(0), '0:00');
  assert.equal(formatPlayerTime(9.8), '0:09');
  assert.equal(formatPlayerTime(125), '2:05');
  assert.equal(formatPlayerTime(3661), '1:01:01');
});

test('formatRemainingTime calculates negative countdown accurately', () => {
  assert.equal(formatRemainingTime(0, 0), '0:00');
  assert.equal(formatRemainingTime(45, 180), '-2:15');
  assert.equal(formatRemainingTime(190, 180), '-0:00');
  assert.equal(formatRemainingTime(-10, 180), '-3:00');
});

test('clampSeekTime keeps seek position within video bounds', () => {
  assert.equal(clampSeekTime(-12, 100), 0);
  assert.equal(clampSeekTime(150, 100), 100);
  assert.equal(clampSeekTime(42.5, 100), 42.5);
  assert.equal(clampSeekTime(25, 0), 25);
});

test('calculateScrubRatio normalizes normal and rotated pointers', () => {
  const rect = { left: 100, top: 200, width: 400, height: 200 };
  assert.equal(calculateScrubRatio(200, 0, rect, false), 0.25);
  assert.equal(calculateScrubRatio(999, 0, rect, false), 1);
  assert.equal(calculateScrubRatio(0, 0, rect, false), 0);
  assert.equal(calculateScrubRatio(0, 300, rect, true), 0.5);
  assert.equal(calculateScrubRatio(0, 900, rect, true), 1);
});

test('findActiveSubtitleCue deduplicates stacked cues and handles boundaries', () => {
  const cues = [
    { start: 1, end: 3, text: 'Hello DICE' },
    { start: 2, end: 4, text: 'Hello DICE' },
    { start: 2, end: 4, text: 'Welcome!' },
  ];
  assert.equal(findActiveSubtitleCue(cues, 0.9), '');
  assert.equal(findActiveSubtitleCue(cues, 1.0), 'Hello DICE');
  assert.equal(findActiveSubtitleCue(cues, 2.5), 'Hello DICE\nWelcome!');
  assert.equal(findActiveSubtitleCue(cues, 4.0), '');
});

test('getNextVideoInLibrary prefers same category and wraps cleanly', () => {
  const list = [
    makeVideo('a', 'Stage'),
    makeVideo('b', 'Studio'),
    makeVideo('c', 'Stage'),
  ];
  assert.equal(getNextVideoInLibrary(list, 'a')?.id, 'c');
  assert.equal(getNextVideoInLibrary(list, 'c')?.id, 'a');
  assert.equal(getNextVideoInLibrary(list, 'b')?.id, 'c');
  assert.equal(getNextVideoInLibrary([makeVideo('only', 'Stage')], 'only'), null);
});

test('shouldShowNextVideoPrompt triggers near video end unless dismissed', () => {
  assert.equal(shouldShowNextVideoPrompt(170, 180, true, false), true);
  assert.equal(shouldShowNextVideoPrompt(120, 180, true, false), false);
  assert.equal(shouldShowNextVideoPrompt(175, 180, true, true), false);
  assert.equal(shouldShowNextVideoPrompt(175, 180, false, false), false);
  assert.equal(shouldShowNextVideoPrompt(17, 20, true, false), true);
  assert.equal(shouldShowNextVideoPrompt(10, 20, true, false), false);
});

test('formatHoverCuePreview collapses whitespace and truncates nicely', () => {
  assert.equal(formatHoverCuePreview('Line one\nLine two'), 'Line one Line two');
  const long = 'This is a very long subtitle line that should be cleanly truncated for hover';
  const result = formatHoverCuePreview(long, 30);
  assert.equal(result.length <= 30, true);
  assert.equal(result.endsWith('…'), true);
});
