import { ArrowLeft, Check, Play, RotateCcw, Share2, Snowflake } from 'lucide-react';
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
    <article className="min-h-screen bg-[#0A1310] text-[#FAF5EB]">
      {/* Full-Bleed Cinematic Hero Section */}
      <section className="relative w-full min-h-[58svh] sm:min-h-[76vh] lg:min-h-[82vh] flex items-end overflow-hidden bg-[#070E0B]">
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
            <div className="w-full h-full bg-gradient-to-br from-[#1C3129] via-[#0F1B17] to-[#070E0B]" />
          )}

          {/* Measured directional scrims blending seamlessly into #0A1310 */}
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-r from-[#0A1310] via-[#0A1310]/68 to-transparent"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-t from-[#0A1310] via-[#0A1310]/45 to-[#070E0B]/55"
          />
        </div>

        {/* Hero Foreground Stack */}
        <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-8 pt-20 sm:pt-28 pb-10 sm:pb-16 space-y-5 sm:space-y-6">
          {/* Quiet Back Navigation */}
          <div>
            <button
              type="button"
              onClick={onBack}
              className="group inline-flex items-center gap-2 text-sm font-medium text-[#FAF5EB]/80 hover:text-[#F2D98D] transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] rounded"
            >
              <ArrowLeft className="w-4 h-4 transition-transform duration-150 group-hover:-translate-x-0.5" />
              <span>{copy.backToBrowse}</span>
            </button>
          </div>

          <div className="max-w-3xl space-y-3.5 sm:space-y-5">
            {video.isFansubOriginal && (
              <div className="flex items-center gap-2 text-[11px] sm:text-xs tracking-[0.18em] font-semibold text-[#F2D98D]">
                <Snowflake className="w-3.5 h-3.5 text-[#E5C158] shrink-0" aria-hidden="true" />
                <span>{copy.fansubOriginal}</span>
              </div>
            )}

            <h1
              className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold text-[#FAF5EB] leading-[1.1] tracking-tight"
              style={{ textWrap: 'balance' }}
            >
              {title}
            </h1>

            {/* Clean Unboxed Metadata Row */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#B9C4BD] font-medium">
              {video.isNew && (
                <>
                  <span className="text-[#F2D98D] font-semibold">{copy.newLabel}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="font-mono-tabular text-[#FAF5EB]">{video.releaseDate}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">{video.durationLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="text-[#FAF5EB]/90">{subtitleText}</span>
            </div>

            {/* Watch Progress Bar if user previously started this video */}
            {progressPercent > 0 && (
              <div className="max-w-sm space-y-1.5 pt-1">
                <div className="h-1 w-full bg-white/20 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-[#C81E3A] to-[#E5C158] rounded-full"
                    style={{ width: `${progressPercent}%` }}
                  />
                </div>
                <p className="text-xs font-mono-tabular text-[#FAF5EB]/70">
                  {copy.resumedFrom} {formatPlayerTime(progress.currentTime)} /{' '}
                  {formatPlayerTime(progress.duration)}
                </p>
              </div>
            )}

            {/* Primary & Secondary Actions */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap sm:items-center gap-2.5 sm:gap-3 pt-1.5 sm:pt-2 max-w-md sm:max-w-none">
              <button
                type="button"
                onClick={() => onPlay(video)}
                className={`${
                  progress ? 'col-span-2' : 'col-span-1'
                } sm:col-span-1 inline-flex items-center justify-center gap-2.5 px-5 py-3 sm:px-6 bg-[#C81E3A] hover:bg-[#A2162F] text-[#FAF5EB] font-semibold text-sm sm:text-base rounded shadow-[0_8px_24px_rgba(200,30,58,0.32)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]`}
              >
                <Play className="w-5 h-5 fill-[#FAF5EB]" />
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
                  className="inline-flex items-center justify-center gap-2 px-4 py-3 sm:px-5 bg-[#12201B]/85 hover:bg-[#1C3129] text-[#FAF5EB] border border-white/15 backdrop-blur-sm font-medium text-sm sm:text-base rounded transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>{copy.startOver}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 bg-[#12201B]/85 hover:bg-[#1C3129] text-[#FAF5EB]/90 hover:text-[#FAF5EB] border border-[#E5C158]/25 backdrop-blur-sm font-medium text-sm sm:text-base rounded transition-colors whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
              >
                {copied ? (
                  <>
                    <Check className="w-4 h-4 text-[#E5C158]" />
                    <span>{copy.linkCopied}</span>
                  </>
                ) : (
                  <>
                    <Share2 className="w-4 h-4 text-[#E5C158]" />
                    <span>{copy.copyLink}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Details & Credits Band */}
      <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 sm:py-14 space-y-10 sm:space-y-16">
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-16 pb-8 sm:pb-12 border-b border-[#E5C158]/15">
          {/* Synopsis & Translation Credit */}
          <div className="lg:col-span-2 space-y-5 sm:space-y-6">
            <p className="text-sm sm:text-lg text-[#FAF5EB]/90 leading-relaxed max-w-3xl">
              {description}
            </p>

            <div className="pt-4 sm:pt-5 border-t border-white/10">
              <p className="text-sm font-semibold text-[#F2D98D]">
                {copy.translatedByBanner}
              </p>
            </div>
          </div>

          {/* Unboxed Metadata Column (2-col compact on phones) */}
          <dl className="grid grid-cols-2 lg:grid-cols-1 gap-x-5 gap-y-3.5 text-sm">
            <div className="flex flex-col gap-0.5 col-span-2 lg:col-span-1">
              <dt className="text-[#B9C4BD] text-xs">{copy.category}</dt>
              <dd className="text-[#FAF5EB] font-medium">{categoryText}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[#B9C4BD] text-xs">{copy.subtitles}</dt>
              <dd className="text-[#FAF5EB] font-medium">{subtitleText}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[#B9C4BD] text-xs">{copy.originalCredit}</dt>
              <dd className="text-[#FAF5EB] font-medium">{video.originalCredit}</dd>
            </div>
            <div className="flex flex-col gap-0.5 col-span-2 lg:col-span-1">
              <dt className="text-[#B9C4BD] text-xs">{copy.translatorCreditLabel}</dt>
              <dd className="text-[#FAF5EB] font-medium">{video.translatorCredit}</dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[#B9C4BD] text-xs">{copy.releaseDate}</dt>
              <dd className="text-[#FAF5EB] font-mono-tabular font-medium">
                {video.releaseDate}
              </dd>
            </div>
            <div className="flex flex-col gap-0.5">
              <dt className="text-[#B9C4BD] text-xs">{copy.duration}</dt>
              <dd className="text-[#FAF5EB] font-mono-tabular font-medium">
                {video.durationLabel}
              </dd>
            </div>
          </dl>
        </div>

        {/* Related Videos Grid */}
        {related.length > 0 && (
          <div className="space-y-5 sm:space-y-6 pb-4">
            <h2 className="font-display text-lg sm:text-2xl font-bold text-[#FAF5EB] tracking-tight flex items-center gap-2">
              <span className="inline-block w-1 h-5 bg-gradient-to-b from-[#E5C158] to-[#C81E3A] rounded-xs" aria-hidden="true" />
              <span>{copy.relatedVideos}</span>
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
