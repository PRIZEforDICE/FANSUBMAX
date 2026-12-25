/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { CategoryRow } from './components/CategoryRow';
import { ChristmasAmbience } from './components/ChristmasAmbience';
import { Footer, FooterTopic } from './components/Footer';
import { HeroBanner } from './components/HeroBanner';
import { InfoDialog } from './components/InfoDialog';
import { LibrarySkeleton } from './components/LibrarySkeleton';
import { Navbar, NavSection } from './components/Navbar';
import { SearchGridView } from './components/SearchGridView';
import { VideoDetailPage } from './components/VideoDetailPage';
import { VideoWatchPage } from './components/VideoWatchPage';
import { getCopy } from './i18n/translations';
import { contentService } from './services/contentService';
import {
  CategoryItem,
  SiteSettings,
  UiLanguage,
  VideoItem,
  WatchProgressRecord,
} from './types/fansub';
import { getNextVideoInLibrary } from './utils/playerUtils';
import {
  findVideoBySlug,
  getVideoDetailPath,
  getVideoWatchPath,
  isReservedPath,
  parseAppRoute,
} from './utils/slugUtils';

const AdminDashboard = lazy(() =>
  import('./components/AdminDashboard').then((m) => ({ default: m.AdminDashboard }))
);

export default function App() {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [settings, setSettings] = useState<SiteSettings>({
    prizeForDiceUrl: 'https://prizefordice.com',
    contactEmail: 'fansub@prizefordice.com',
    platformTagline: 'A fan-made subtitle platform by PRIZE FOR DICE.',
  });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Always default to English on every initial load
  const [uiLang, setUiLang] = useState<UiLanguage>('en');
  const [activeSection, setActiveSection] = useState<NavSection>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState('all');

  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname);
  const [footerTopic, setFooterTopic] = useState<FooterTopic | null>(null);
  const [adminOpen, setAdminOpen] = useState<boolean>(
    () => window.location.hash === '#admin' || window.location.pathname === '/admin'
  );
  const [watchProgressMap, setWatchProgressMap] = useState<Record<string, WatchProgressRecord>>(
    () => contentService.getAllWatchProgress()
  );

  const copy = getCopy(uiLang);

  const navigateToPath = useCallback((nextPath: string, replace = false) => {
    if (window.location.pathname !== nextPath) {
      if (replace) {
        window.history.replaceState(null, '', nextPath);
      } else {
        window.history.pushState(null, '', nextPath);
      }
    }
    setCurrentPath(nextPath);
  }, []);

  const refreshWatchProgress = useCallback(() => {
    setWatchProgressMap(contentService.getAllWatchProgress());
  }, []);

  const loadLibrary = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await contentService.fetchLibrary();
      setVideos(data.videos);
      setCategories(data.categories);
      setSettings(data.settings);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load FANSUB library.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLibrary();
  }, [loadLibrary]);

  useEffect(() => {
    const onLocationChange = () => {
      setCurrentPath(window.location.pathname);
      setAdminOpen(window.location.hash === '#admin' || window.location.pathname === '/admin');
    };
    window.addEventListener('hashchange', onLocationChange);
    window.addEventListener('popstate', onLocationChange);
    return () => {
      window.removeEventListener('hashchange', onLocationChange);
      window.removeEventListener('popstate', onLocationChange);
    };
  }, []);

  const handleToggleUiLang = (lang: UiLanguage) => {
    setUiLang(lang);
  };

  const handleSelectSection = (section: NavSection) => {
    setSearchQuery('');
    setActiveSection(section);
    setSelectedCategoryFilter('all');
    if (!isReservedPath(window.location.pathname)) {
      navigateToPath('/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleExitAdmin = () => {
    if (window.location.hash === '#admin' || window.location.pathname === '/admin') {
      navigateToPath('/', true);
    }
    setAdminOpen(false);
  };

  const handleOpenVideoDetail = useCallback(
    (video: VideoItem) => {
      setSearchQuery('');
      navigateToPath(getVideoDetailPath(video));
    },
    [navigateToPath]
  );

  const handleCloseVideoDetail = useCallback(() => {
    navigateToPath('/');
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [navigateToPath]);

  const handlePlayVideo = useCallback(
    (video: VideoItem) => {
      setSearchQuery('');
      navigateToPath(getVideoWatchPath(video));
    },
    [navigateToPath]
  );

  const handleStartOverVideo = useCallback(
    (video: VideoItem) => {
      contentService.clearWatchProgress(video.id);
      refreshWatchProgress();
      setSearchQuery('');
      navigateToPath(getVideoWatchPath(video));
    },
    [refreshWatchProgress, navigateToPath]
  );

  const heroVideos = useMemo(() => {
    const heroes = videos.filter((v) => v.isHero);
    if (heroes.length > 0) return heroes;
    return videos.slice(0, 1);
  }, [videos]);

  const featuredVideos = useMemo(
    () => videos.filter((v) => v.isFeatured),
    [videos]
  );

  const recentlyAddedVideos = useMemo(
    () =>
      [...videos].sort(
        (a, b) => Date.parse(b.releaseDate || b.createdAt) - Date.parse(a.releaseDate || a.createdAt)
      ),
    [videos]
  );

  const continueWatchingVideos = useMemo(
    () => videos.filter((v) => Boolean(watchProgressMap[v.id])),
    [videos, watchProgressMap]
  );

  const appRoute = useMemo(
    () => (adminOpen ? { kind: 'admin' as const } : parseAppRoute(currentPath)),
    [adminOpen, currentPath]
  );

  const isVideoRoute = appRoute.kind === 'detail' || appRoute.kind === 'watch';
  const activeRouteVideo = useMemo(
    () =>
      appRoute.kind === 'detail' || appRoute.kind === 'watch'
        ? findVideoBySlug(videos, appRoute.slug)
        : null,
    [appRoute, videos]
  );
  const detailVideo = appRoute.kind === 'detail' ? activeRouteVideo : null;
  const watchVideo = appRoute.kind === 'watch' ? activeRouteVideo : null;

  const nextPlayingVideo = useMemo(
    () => (watchVideo ? getNextVideoInLibrary(videos, watchVideo.id) : null),
    [videos, watchVideo]
  );

  useEffect(() => {
    if (watchVideo) {
      const displayTitle =
        uiLang === 'th' && watchVideo.titleTh ? watchVideo.titleTh : watchVideo.title;
      document.title = `Watch ${displayTitle} | FANSUB by PRIZE FOR DICE`;
    } else if (detailVideo) {
      const displayTitle =
        uiLang === 'th' && detailVideo.titleTh ? detailVideo.titleTh : detailVideo.title;
      document.title = `${displayTitle} | FANSUB by PRIZE FOR DICE`;
    } else {
      document.title = 'FANSUB by PRIZE FOR DICE';
    }
  }, [watchVideo, detailVideo, uiLang]);

  const filteredGridVideos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return videos.filter((v) => {
      if (
        selectedCategoryFilter !== 'all' &&
        v.category !== selectedCategoryFilter &&
        !v.categories.includes(selectedCategoryFilter)
      ) {
        return false;
      }

      if (!q) return true;

      const haystack = [
        v.title,
        v.titleTh ?? '',
        v.description,
        v.descriptionTh ?? '',
        v.category,
        ...v.categories,
        ...v.subtitles.map((s) => `${s.label} ${s.lang}`),
        v.originalCredit,
      ]
        .join(' ')
        .toLowerCase();

      return haystack.includes(q);
    });
  }, [videos, selectedCategoryFilter, searchQuery]);

  if (adminOpen) {
    return (
      <Suspense fallback={<div className="min-h-screen bg-[#0A1310]" />}>
        <AdminDashboard
          onExit={handleExitAdmin}
          onLibraryChanged={() => {
            contentService.clearSubtitleCache();
            void loadLibrary();
          }}
        />
      </Suspense>
    );
  }

  const showSearchOrGrid = Boolean(searchQuery.trim()) || activeSection !== 'home';
  const gridHeading = searchQuery.trim() ? copy.searchResultsTitle : copy.navAllVideos;

  return (
    <div className="min-h-screen bg-[#0A1310] text-[#FAF5EB] flex flex-col">
      {!watchVideo && <ChristmasAmbience />}
      <Navbar
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        searchQuery={searchQuery}
        onSearchChange={(q) => {
          setSearchQuery(q);
          if (q.trim() && isVideoRoute) {
            navigateToPath('/', true);
          }
        }}
        uiLang={uiLang}
        onToggleUiLang={handleToggleUiLang}
        prizeForDiceUrl={settings.prizeForDiceUrl}
      />

      <main className="flex-1">
        {loading ? (
          <LibrarySkeleton />
        ) : loadError ? (
          <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center space-y-4">
            <p className="text-base text-white font-medium">{loadError}</p>
            <button
              type="button"
              onClick={loadLibrary}
              className="px-5 py-2.5 bg-[#C81E3A] hover:bg-[#A2162F] text-[#FAF5EB] text-sm font-semibold rounded transition-colors"
            >
              Retry
            </button>
          </div>
        ) : watchVideo ? (
          <VideoWatchPage
            video={watchVideo}
            allVideos={videos}
            categories={categories}
            nextVideo={nextPlayingVideo}
            uiLang={uiLang}
            watchProgressMap={watchProgressMap}
            onBackToDetails={handleOpenVideoDetail}
            onSelectWatchVideo={handlePlayVideo}
            onProgressUpdated={refreshWatchProgress}
          />
        ) : detailVideo ? (
          <VideoDetailPage
            video={detailVideo}
            allVideos={videos}
            categories={categories}
            uiLang={uiLang}
            watchProgressMap={watchProgressMap}
            onBack={handleCloseVideoDetail}
            onPlay={handlePlayVideo}
            onStartOver={handleStartOverVideo}
            onSelectRelated={handleOpenVideoDetail}
          />
        ) : isVideoRoute ? (
          <div className="min-h-[70vh] flex flex-col items-center justify-center px-4 text-center space-y-4 pt-20">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#FAF5EB]">
              {copy.videoNotFoundTitle}
            </h1>
            <p className="text-sm sm:text-base text-[#B9C4BD] max-w-md">
              {copy.videoNotFoundBody}
            </p>
            <button
              type="button"
              onClick={handleCloseVideoDetail}
              className="px-6 py-2.5 bg-[#C81E3A] hover:bg-[#A2162F] text-[#FAF5EB] text-sm font-semibold rounded transition-colors"
            >
              {copy.backToBrowse}
            </button>
          </div>
        ) : showSearchOrGrid ? (
          <SearchGridView
            heading={gridHeading}
            videos={filteredGridVideos}
            categories={categories}
            selectedCategory={selectedCategoryFilter}
            onSelectCategory={setSelectedCategoryFilter}
            searchQuery={searchQuery}
            onClearSearch={() => {
              setSearchQuery('');
              setSelectedCategoryFilter('all');
            }}
            uiLang={uiLang}
            watchProgressMap={watchProgressMap}
            onPlay={handlePlayVideo}
            onMoreInfo={handleOpenVideoDetail}
          />
        ) : videos.length === 0 ? (
          <section className="relative w-full min-h-[78svh] lg:min-h-[84vh] flex items-end overflow-hidden bg-[#070E0B]">
            <div className="absolute inset-0">
              <img
                src="/src/assets/images/hero_dice_concert_showcase_1797256121049.jpg"
                alt="PRIZE FOR DICE | FANSUB"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center opacity-50"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-r from-[#0A1310] via-[#0A1310]/75 to-transparent"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-gradient-to-t from-[#0A1310] via-[#0A1310]/40 to-[#070E0B]/50"
              />
            </div>

            <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-8 pb-20 pt-28">
              <div className="max-w-2xl space-y-4">
                <div className="flex items-center gap-2.5 text-xs tracking-[0.18em] font-semibold text-[#F2D98D]">
                  <span className="inline-block w-1.5 h-3.5 bg-[#E5C158]" aria-hidden="true" />
                  <span>{copy.fansubOriginal}</span>
                </div>
                <h1 className="text-3xl sm:text-5xl font-bold text-[#FAF5EB] leading-[1.1] tracking-tight">
                  PRIZE FOR DICE | FANSUB
                </h1>
                <p className="text-sm sm:text-base text-[#B9C4BD] leading-relaxed max-w-xl">
                  {uiLang === 'th'
                    ? 'ยังไม่มีวิดีโอเผยแพร่ในขณะนี้ ผลงานแปลและคำบรรยายใหม่จะแสดงที่นี่เร็วๆ นี้'
                    : 'No videos published yet. Curated DICE subtitled releases will appear here soon.'}
                </p>
              </div>
            </div>
          </section>
        ) : (
          <>
            <HeroBanner
              heroVideos={heroVideos}
              categories={categories}
              uiLang={uiLang}
              watchProgressMap={watchProgressMap}
              onPlay={handlePlayVideo}
              onMoreInfo={handleOpenVideoDetail}
            />

            <div className="-mt-4 sm:-mt-8 relative z-20 space-y-2 pb-4">
              {continueWatchingVideos.length > 0 && (
                <CategoryRow
                  title={copy.continueWatchingRow}
                  videos={continueWatchingVideos}
                  uiLang={uiLang}
                  watchProgressMap={watchProgressMap}
                  onPlay={handlePlayVideo}
                  onMoreInfo={handleOpenVideoDetail}
                />
              )}

              <CategoryRow
                title={copy.featuredRow}
                videos={featuredVideos}
                uiLang={uiLang}
                watchProgressMap={watchProgressMap}
                onPlay={handlePlayVideo}
                onMoreInfo={handleOpenVideoDetail}
              />

              <CategoryRow
                title={copy.recentlyAddedRow}
                videos={recentlyAddedVideos}
                uiLang={uiLang}
                watchProgressMap={watchProgressMap}
                onPlay={handlePlayVideo}
                onMoreInfo={handleOpenVideoDetail}
              />

              {categories.map((cat) => {
                const catVideos = videos.filter(
                  (v) => v.category === cat.name || v.categories.includes(cat.name)
                );
                return (
                  <CategoryRow
                    key={cat.id}
                    id={`cat-${cat.slug}`}
                    title={uiLang === 'th' ? cat.nameTh : cat.name}
                    videos={catVideos}
                    uiLang={uiLang}
                    watchProgressMap={watchProgressMap}
                    onPlay={handlePlayVideo}
                    onMoreInfo={handleOpenVideoDetail}
                  />
                );
              })}

              <CategoryRow
                title={copy.allVideosRow}
                videos={videos}
                uiLang={uiLang}
                watchProgressMap={watchProgressMap}
                onPlay={handlePlayVideo}
                onMoreInfo={handleOpenVideoDetail}
              />
            </div>
          </>
        )}
      </main>

      <Footer
        uiLang={uiLang}
        settings={settings}
        onOpenTopic={setFooterTopic}
      />

      {/* Footer Info Modal */}
      <InfoDialog
        topic={footerTopic}
        uiLang={uiLang}
        settings={settings}
        onClose={() => setFooterTopic(null)}
      />
    </div>
  );
}
