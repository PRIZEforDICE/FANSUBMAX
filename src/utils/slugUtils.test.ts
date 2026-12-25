import test from 'node:test';
import assert from 'node:assert/strict';
import type { VideoItem } from '../types/fansub';
import {
  findVideoByPath,
  findVideoBySlug,
  getVideoDetailPath,
  getVideoSlug,
  getVideoWatchPath,
  isReservedPath,
  parseAppRoute,
  slugifyVideoTitle,
} from './slugUtils';

function makeVideo(overrides: Partial<VideoItem> & { id: string; title: string }): VideoItem {
  return {
    description: 'Desc',
    thumbnailUrl: '/thumb.jpg',
    videoUrl: '/video.mp4',
    sourceType: 'mp4',
    releaseYear: 2026,
    releaseDate: '2026-12-14',
    durationLabel: '48:56',
    durationSeconds: 2936,
    category: 'DICE Content',
    categories: ['DICE Content'],
    subtitles: [],
    originalCredit: 'DICE Official',
    translatorCredit: 'PRIZE FOR DICE',
    isFansubOriginal: true,
    isHero: false,
    isFeatured: false,
    isNew: true,
    status: 'published',
    publishAt: '2026-12-01T00:00:00.000Z',
    displayOrder: 1,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

test('slugifyVideoTitle formats complex fan-sub titles cleanly', () => {
  const title = "[FAN-ENGSUB] DICE 'Birthday but with Dia...mond (DICE YEAR ONE: Birthday but with DICE)";
  const slug = slugifyVideoTitle(title);
  assert.equal(
    slug,
    'fan-engsub-dice-birthday-but-with-dia-mond-dice-year-one-birthday-but-with-dice'
  );
  assert.equal(slug.startsWith('-'), false);
  assert.equal(slug.endsWith('-'), false);
  assert.equal(slug.includes('--'), false);
});

test('slugifyVideoTitle preserves Thai text for Thai-only titles', () => {
  const slug = slugifyVideoTitle('เบื้องหลังแสงไฟบนเวที DICE');
  assert.equal(slug, 'เบื้องหลังแสงไฟบนเวที-dice');
});

test('isReservedPath recognizes root, admin, api, assets, and media paths', () => {
  assert.equal(isReservedPath('/'), true);
  assert.equal(isReservedPath('/admin'), true);
  assert.equal(isReservedPath('/api/library'), true);
  assert.equal(isReservedPath('/assets/logo.png'), true);
  assert.equal(isReservedPath('/media/sample.mp4'), true);
  assert.equal(isReservedPath('/dice-stage-showcase'), false);
});

test('getVideoDetailPath and findVideoByPath round-trip English and encoded Thai slugs', () => {
  const v1 = makeVideo({
    id: 'vid-1',
    title: "[FAN-ENGSUB] DICE 'Birthday but with Dia...mond",
  });
  const v2 = makeVideo({
    id: 'vid-2',
    title: 'คอนเสิร์ตพิเศษ DICE',
  });
  const list = [v1, v2];

  assert.equal(getVideoSlug(v1), 'fan-engsub-dice-birthday-but-with-dia-mond');
  assert.equal(getVideoDetailPath(v1), '/fan-engsub-dice-birthday-but-with-dia-mond');
  assert.equal(findVideoByPath(list, '/fan-engsub-dice-birthday-but-with-dia-mond')?.id, 'vid-1');
  assert.equal(findVideoByPath(list, `/${encodeURIComponent(getVideoSlug(v2))}`)?.id, 'vid-2');
  assert.equal(findVideoByPath(list, '/vid-1')?.id, 'vid-1');
  assert.equal(findVideoByPath(list, '/does-not-exist'), null);
  assert.equal(findVideoByPath(list, '/'), null);
  assert.equal(findVideoByPath(list, '/admin'), null);
});

test('getVideoWatchPath and parseAppRoute handle detail, watch, and reserved routes', () => {
  const v1 = makeVideo({
    id: 'vid-1',
    title: "[FAN-ENGSUB] DICE 'Birthday but with Dia...mond",
  });
  const v2 = makeVideo({
    id: 'vid-2',
    title: 'คอนเสิร์ตพิเศษ DICE',
  });
  const list = [v1, v2];

  assert.equal(getVideoWatchPath(v1), '/fan-engsub-dice-birthday-but-with-dia-mond/watch');
  assert.deepEqual(parseAppRoute('/'), { kind: 'home' });
  assert.deepEqual(parseAppRoute('/admin'), { kind: 'admin' });
  assert.deepEqual(parseAppRoute('/admin/videos'), { kind: 'admin' });
  assert.deepEqual(parseAppRoute('/api/library'), { kind: 'home' });
  assert.deepEqual(parseAppRoute('/fan-engsub-dice-birthday-but-with-dia-mond'), {
    kind: 'detail',
    slug: 'fan-engsub-dice-birthday-but-with-dia-mond',
  });
  assert.deepEqual(parseAppRoute('/fan-engsub-dice-birthday-but-with-dia-mond/watch'), {
    kind: 'watch',
    slug: 'fan-engsub-dice-birthday-but-with-dia-mond',
  });
  assert.deepEqual(parseAppRoute('/fan-engsub-dice-birthday-but-with-dia-mond/watch/'), {
    kind: 'watch',
    slug: 'fan-engsub-dice-birthday-but-with-dia-mond',
  });
  assert.deepEqual(parseAppRoute('/watch/fan-engsub-dice-birthday-but-with-dia-mond'), {
    kind: 'watch',
    slug: 'fan-engsub-dice-birthday-but-with-dia-mond',
  });

  const thaiWatchPath = `/${encodeURIComponent(getVideoSlug(v2))}/watch`;
  const thaiRoute = parseAppRoute(thaiWatchPath);
  assert.equal(thaiRoute.kind, 'watch');
  if (thaiRoute.kind === 'watch') {
    assert.equal(findVideoBySlug(list, thaiRoute.slug)?.id, 'vid-2');
  }
  assert.equal(findVideoByPath(list, '/fan-engsub-dice-birthday-but-with-dia-mond/watch')?.id, 'vid-1');
});
