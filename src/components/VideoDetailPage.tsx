import { ArrowLeft, Check, Play, RotateCcw, Share2 } from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { getCopy } from '../i18n/translations';
import { contentService } from '../services/contentService';
import { CategoryItem, UiLanguage, VideoItem, WatchProgressRecord } from '../types/fansub';
import { formatPlayerTime } from '../utils/playerUtils';
import { getVideoDetailPath } from '../utils/slugUtils';
import { VideoCard } from './VideoCard';

interface VideoDetailPageProps {
  video: VideoItem;
  allVideos: VideoItem[];
  categories: CategoryItem[];
  uiLang: UiLanguage;
  watchProgressMap: Record<string, WatchProgressRecord>;
  onBack: () => void;
  onPlay: (video: VideoItem) => void;
  onStartOver: (video: VideoItem) => void;
  onSelectRelated: (video: VideoItem) => void;
}

export const VideoDetailPage: React.FC<VideoDetailPageProps> = ({
  video,
  allVideos,
  categories,
  uiLang,
  watchProgressMap,
  onBack,
  onPlay,
  onStartOver,
  onSelectRelated,
}) => {
  const [imgError, setImgError] = useState(false);
  const [copied, setCopied] = useState(false);
  const copy = getCopy(uiLang);

  const title = uiLang === 'th' && video.titleTh ? video.titleTh : video.title;
  const description =
    uiLang === 'th' && video.descriptionTh ? video.descriptionTh : video.description;
  const subtitleText = video.subtitles.map((s) => s.label).join(' · ') || 'SUB';
  const categoryLabels = (video.categories.length > 0 ? video.categories : [video.category])
    .filter(Boolean)
    .map((raw) => {
      const matched = categories.find(
        (c) => c.slug.toLowerCase() === raw.toLowerCase() || c.name.toLowerCase() === raw.toLowerCase()
      );
      if (!matched) return raw;
      return uiLang === 'th' && matched.nameTh ? matched.nameTh : matched.name;
    });
  const categoryText = Array.from(new Set(categoryLabels)).join(', ');
  const progress = watchProgressMap[video.id];
  const progressPercent =
    progress && progress.duration > 0
      ? Math.min(100, Math.max(2, (progress.currentTime / progress.duration) * 100))
      : 0;

  useEffect(() => {
    setImgError(false);
    setCopied(false);
    contentService.prefetchVideoSubtitles(video, uiLang);
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [video, uiLang]);

  const related = allVideos
    .filter((v) => v.id !== video.id)
    .sort((a, b) => {
      const aMatch = a.category === video.category ? 1 : 0;
      const bMatch = b.category === video.category ? 1 : 0;
      return bMatch - aMatch;
    })
    .slice(0, 8);

  const handleCopyLink = async () => {
    const shareUrl = `${window.location.origin}${getVideoDetailPath(video)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback ignored in restricted contexts
    }
  };

  return (
    <article className="min-h-screen bg-[#141414] text-white">
      {/* Full-Bleed Cinematic Hero Section */}
      <section className="relative w-full min-h-[68vh] sm:min-h-[76vh] lg:min-h-[82vh] flex items-end overflow-hidden bg-[#080808]">
        <div className="absolute inset-0">
          {!imgError ? (
            <img
              src={video.heroBannerUrl || video.thumbnailUrl}
              alt={title}
              fetchPriority="high"
              onError={() => setImgError(true)}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center"
            />
          ) : (
            <div className="w-full h-full bg-gradient-to-br from-[#232328] via-[#18181B] to-[#080808]" />
          )}

          {/* Measured directional scrims blending seamlessly into #141414 */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#141414] via-[#141414]/65 to-transparent"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#141414] via-[#141414]/45 to-[#080808]/55"
          />
        </div>

        {/* Hero Foreground Stack */}
        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-24 sm:pt-28 pb-12 sm:pb-16 space-y-6">
          {/* Quiet Back Navigation */}
          <div>
            <button
              type="button"
              onClick={onBack}
              className="group inline-flex items-center gap-2 text-sm font-medium text-white/80 hover:text-white transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6] rounded"
            >
              <ArrowLeft className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
              <span>{copy.backToBrowse}</span>
            </button>
          </div>

          <div className="max-w-3xl space-y-4 sm:space-y-5">
            {video.isFansubOriginal && (
              <div className="flex items-center gap-2.5 text-[11px] sm:text-xs tracking-[0.18em] font-semibold text-white/90">
                <span className="inline-block w-1.5 h-3.5 bg-[#8B5CF6]" aria-hidden="true" />
                <span>{copy.fansubOriginal}</span>
              </div>
            )}

            <h1
              className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold text-white leading-[1.1] tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              {title}
            </h1>

            {/* Clean Unboxed Metadata Row */}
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

            {/* Watch Progress Bar if user previously started this video */}
            {progressPercent > 0 && (
              <div className="max-w-sm space-y-1.5 pt-1">
                <div className="h-1 w-full bg-white/20 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#8B5CF6] rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="text-xs font-mono-tabular text-white/65">
                  {copy.resumedFrom} {formatPlayerTime(progress.currentTime)} /{' '}
                  {formatPlayerTime(progress.duration)}
                </p>
              </div>
            )}

            {/* Primary & Secondary Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => onPlay(video)}
                className="inline-flex items-center gap-2.5 px-6 py-3 bg-white hover:bg-white/90 text-[#080808] font-semibold text-sm sm:text-base rounded transition-transform duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
              >
                <Play className="w-5 h-5 fill-[#080808]" />
                <span>
                  {progress
                    ? `${copy.resume} (${formatPlayerTime(progress.currentTime)})`
                    : copy.watchNow}
                </span>
              </button>

              {progress && (
                <button
                  type="button"
                  onClick={() => onStartOver(video)}
                  className="inline-flex items-center gap-2 px-5 py-3 bg-white/12 hover:bg-white/20 text-white backdrop-blur-sm font-medium text-sm sm:text-base rounded transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{copy.startOver}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-2 px-4 py-3 bg-white/10 hover:bg-white/18 text-white/90 hover:text-white backdrop-blur-sm font-medium text-sm rounded transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B5CF6]"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#A78BFA]" />
                    <span>{copy.linkCopied}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <span>{copy.copyLink}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Details & Credits Band */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-10 sm:py-14 space-y-12 sm:space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 lg:gap-16 pb-10 sm:pb-12 border-b border-white/10">
          {/* Synopsis & Translation Credit */}
          <div className="lg:col-span-2 space-y-6">
            <p className="text-base sm:text-lg text-white/90 leading-relaxed max-w-3xl">
              {description}
            </p>

            <div className="pt-5 border-t border-white/10">
              <p className="text-sm font-semibold text-white">
                {copy.translatedByBanner}
              </p>
            </div>
          </div>

          {/* Unboxed Metadata Column */}
          <dl className="space-y-3.5 text-sm">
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
            <div className="grid grid-cols-2 gap-4 pt-1">
              <div className="flex flex-col gap-0.5">
                <dt className="text-[#B3B3B3] text-xs">{copy.releaseDate}</dt>
                <dd className="text-white font-mono-tabular font-medium">
                  {video.releaseDate}
                </dd>
              </div>
              <div className="flex flex-col gap-0.5">
                <dt className="text-[#B3B3B3] text-xs">{copy.duration}</dt>
                <dd className="text-white font-mono-tabular font-medium">
                  {video.durationLabel}
                </dd>
              </div>
            </div>
          </dl>
        </div>

        {/* Related Videos Grid */}
        {related.length > 0 && (
          <div className="space-y-6">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-white tracking-tight">
              {copy.relatedVideos}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
              {related.map((item) => (
                <VideoCard
                  key={item.id}
                  video={item}
                  uiLang={uiLang}
                  progress={watchProgressMap[item.id]}
                  onPlay={onPlay}
                  onMoreInfo={onSelectRelated}
                  variant="grid"
                />
              ))}
            </div>
          </div>
        )}
      </section>
    </article>
  );
};
