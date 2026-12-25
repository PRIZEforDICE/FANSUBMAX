import {
  ArrowLeft,
  Check,
  Maximize2,
  Minimize2,
  Play,
  Share2,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { getCopy } from '../i18n/translations';
import { contentService } from '../services/contentService';
import { CategoryItem, UiLanguage, VideoItem, WatchProgressRecord } from '../types/fansub';
import { formatPlayerTime } from '../utils/playerUtils';
import { getVideoWatchPath } from '../utils/slugUtils';
import { VideoPlayer } from './VideoPlayer';

interface VideoWatchPageProps {
  video: VideoItem;
  allVideos: VideoItem[];
  categories: CategoryItem[];
  nextVideo: VideoItem | null;
  uiLang: UiLanguage;
  watchProgressMap: Record<string, WatchProgressRecord>;
  onBackToDetails: (video: VideoItem) => void;
  onSelectWatchVideo: (video: VideoItem) => void;
  onProgressUpdated: () => void;
}

export const VideoWatchPage: React.FC<VideoWatchPageProps> = ({
  video,
  allVideos,
  categories,
  nextVideo,
  uiLang,
  watchProgressMap,
  onBackToDetails,
  onSelectWatchVideo,
  onProgressUpdated,
}) => {
  const [theaterMode, setTheaterMode] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = getCopy(uiLang);

  const title = uiLang === 'th' && video.titleTh ? video.titleTh : video.title;
  const description =
    uiLang === 'th' && video.descriptionTh ? video.descriptionTh : video.description;
  const subtitleText = video.subtitles.map((s) => s.label).join(' · ') || 'SUB';

  const categoryText = useMemo(() => {
    const labels = (video.categories.length > 0 ? video.categories : [video.category])
      .filter(Boolean)
      .map((raw) => {
        const matched = categories.find(
          (c) =>
            c.slug.toLowerCase() === raw.toLowerCase() ||
            c.name.toLowerCase() === raw.toLowerCase()
        );
        if (!matched) return raw;
        return uiLang === 'th' && matched.nameTh ? matched.nameTh : matched.name;
      });
    return Array.from(new Set(labels)).join(', ');
  }, [video.categories, video.category, categories, uiLang]);

  const queueVideos = useMemo(() => {
    const others = allVideos.filter((v) => v.id !== video.id);
    others.sort((a, b) => {
      if (nextVideo && a.id === nextVideo.id) return -1;
      if (nextVideo && b.id === nextVideo.id) return 1;
      const aMatch = a.category === video.category ? 1 : 0;
      const bMatch = b.category === video.category ? 1 : 0;
      return bMatch - aMatch;
    });
    return others.slice(0, 8);
  }, [allVideos, video.id, video.category, nextVideo]);

  useEffect(() => {
    setCopied(false);
    contentService.prefetchVideoSubtitles(video, uiLang);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [video, uiLang]);

  const handleCopyWatchLink = async () => {
    const shareUrl = `${window.location.origin}${getVideoWatchPath(video)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored in restricted contexts
    }
  };

  return (
    <article className="min-h-screen bg-[#141414] text-white pt-14 sm:pt-16">
      {/* Dedicated Cinema Stage */}
      <section className="w-full bg-[#080808] border-b border-white/8">
        <div
          className={
            theaterMode
              ? 'w-full transition-all duration-200'
              : 'w-full max-w-[1440px] mx-auto sm:px-6 lg:px-8 sm:py-4 transition-all duration-200'
          }
        >
          <div
            className={`relative w-full aspect-video bg-black overflow-hidden ${
              theaterMode
                ? 'max-h-[84vh]'
                : 'max-h-[78vh] sm:rounded-lg sm:ring-1 sm:ring-white/10 shadow-[0_24px_80px_rgba(0,0,0,0.75)]'
            }`}
          >
            <VideoPlayer
              video={video}
              uiLang={uiLang}
              nextVideo={nextVideo}
              variant="page"
              onPlayNext={onSelectWatchVideo}
              onBack={() => onBackToDetails(video)}
              onProgressUpdated={onProgressUpdated}
            />
          </div>
        </div>
      </section>

      {/* Fansub Watch Deck */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-10 space-y-8">
        {/* Title & Action Bar */}
        <div className="space-y-4 pb-7 border-b border-white/10">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onBackToDetails(video)}
              className="group inline-flex items-center gap-2 text-sm font-medium text-white/75 hover:text-white transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded"
            >
              <ArrowLeft className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
              <span>{copy.backToDetails}</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTheaterMode((prev) => !prev)}
                className="hidden lg:inline-flex items-center gap-2 px-3.5 py-2 bg-white/8 hover:bg-white/15 text-white/85 hover:text-white text-xs font-medium rounded transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
              >
                {theaterMode ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span>{copy.defaultView}</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>{copy.theaterMode}</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleCopyWatchLink}
                className="inline-flex items-center gap-2 px-3.5 py-2 bg-white/10 hover:bg-white/18 text-white text-xs font-medium rounded transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#A78BFA]" />
                    <span>{copy.linkCopied}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-3.5 h-3.5" />
                    <span>{copy.copyLink}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="space-y-3 max-w-4xl">
            {video.isFansubOriginal && (
              <div className="flex items-center gap-2 text-[11px] tracking-[0.18em] font-semibold text-white/85">
                <span className="inline-block w-1.5 h-3.5 bg-[#8B5CF6]" aria-hidden="true" />
                <span>{copy.fansubOriginal}</span>
              </div>
            )}

            <h1
              className="font-display text-xl sm:text-3xl font-bold text-white leading-tight tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              {title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#B3B3B3] font-medium">
              {video.isNew && (
                <>
                  <span className="text-[#A78BFA] font-semibold">{copy.newLabel}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="font-mono-tabular text-white">{video.releaseDate}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{video.durationLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-white/90">{subtitleText}</span>
            </div>
          </div>
        </div>

        {/* Main Info + Up Next Queue */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Left: Synopsis, Credits & Shortcut Guide */}
          <div className="lg:col-span-8 space-y-8">
            <div className="space-y-4">
              <p className="text-sm sm:text-base text-white/88 leading-relaxed max-w-3xl">
                {description}
              </p>
              <p className="text-sm font-semibold text-white pt-2">
                {copy.translatedByBanner}
              </p>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4 pt-6 border-t border-white/10 text-sm">
              <div className="flex flex-col gap-0.5">
                <dt className="text-[#B3B3B3] text-xs">{copy.category}</dt>
                <dd className="text-white font-medium">{categoryText}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[#B3B3B3] text-xs">{copy.subtitles}</dt>
                <dd className="text-white font-medium">{subtitleText}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[#B3B3B3] text-xs">{copy.originalCredit}</dt>
                <dd className="text-white font-medium">{video.originalCredit}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[#B3B3B3] text-xs">{copy.translatorCreditLabel}</dt>
                <dd className="text-white font-medium">{video.translatorCredit}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[#B3B3B3] text-xs">{copy.releaseDate}</dt>
                <dd className="text-white font-mono-tabular font-medium">{video.releaseDate}</dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[#B3B3B3] text-xs">{copy.duration}</dt>
                <dd className="text-white font-mono-tabular font-medium">{video.durationLabel}</dd>
              </div>
            </dl>

            <p className="hidden md:block pt-4 border-t border-white/8 text-xs text-white/45 font-mono-tabular">
              {copy.keyboardShortcutsHint}
            </p>
          </div>

          {/* Right: Up Next / Fansub Queue */}
          {queueVideos.length > 0 && (
            <aside className="lg:col-span-4 space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
                <h2 className="font-display text-base sm:text-lg font-bold text-white tracking-tight">
                  {copy.upNextQueue}
                </h2>
                <span className="text-xs font-mono-tabular text-[#B3B3B3]">
                  {queueVideos.length}
                </span>
              </div>

              <div className="divide-y divide-white/8">
                {queueVideos.map((item, idx) => {
                  const itemTitle = uiLang === 'th' && item.titleTh ? item.titleTh : item.title;
                  const itemSubs = item.subtitles.map((s) => s.label).join(' · ') || 'SUB';
                  const itemProgress = watchProgressMap[item.id];
                  const itemPercent =
                    itemProgress && itemProgress.duration > 0
                      ? Math.min(
                          100,
                          Math.max(2, (itemProgress.currentTime / itemProgress.duration) * 100)
                        )
                      : 0;
                  const isImmediateNext = Boolean(nextVideo && item.id === nextVideo.id && idx === 0);

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectWatchVideo(item)}
                      className="group w-full flex items-start gap-3 py-3 text-left hover:bg-white/[0.03] transition-colors rounded px-1 -mx-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                    >
                      <div className="relative w-36 sm:w-40 aspect-video shrink-0 overflow-hidden rounded bg-[#080808]">
                        <img
                          src={item.thumbnailUrl}
                          alt={itemTitle}
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/35 transition-colors flex items-center justify-center">
                          <span className="opacity-0 group-hover:opacity-100 transition-opacity inline-flex items-center justify-center w-9 h-9 rounded-full bg-white/95 text-[#080808]">
                            <Play className="w-4 h-4 fill-[#080808] ml-0.5" />
                          </span>
                        </div>
                        <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 bg-black/80 text-[10px] font-mono-tabular text-white rounded-sm">
                          {item.durationSeconds > 0
                            ? formatPlayerTime(item.durationSeconds)
                            : item.durationLabel}
                        </span>
                        {itemPercent > 0 && (
                          <div className="absolute inset-x-0 bottom-0 h-0.5 bg-white/25">
                            <div
                              className="h-full bg-[#8B5CF6]"
                              style={{ width: `${itemPercent}%` }}
                            />
                          </div>
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1 pt-0.5">
                        {isImmediateNext && (
                          <div className="flex items-center gap-1.5 text-[10px] tracking-[0.14em] font-semibold text-[#A78BFA]">
                            <span className="inline-block w-1 h-2.5 bg-[#8B5CF6]" aria-hidden="true" />
                            <span>{copy.nextVideo}</span>
                          </div>
                        )}
                        <p className="text-sm font-semibold text-white/92 group-hover:text-white leading-snug line-clamp-2 transition-colors">
                          {itemTitle}
                        </p>
                        <p className="text-xs text-[#B3B3B3] truncate">{itemSubs}</p>
                        <p className="text-[11px] font-mono-tabular text-white/45">
                          {item.releaseYear}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </aside>
          )}
        </div>
      </section>
    </article>
  );
};
