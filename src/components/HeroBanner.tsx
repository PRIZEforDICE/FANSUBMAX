import React, { useEffect, useState } from 'react';
import { Info, Play, Snowflake } from 'lucide-react';
import { getCopy } from '../i18n/translations';
import { contentService } from '../services/contentService';
import { CategoryItem, UiLanguage, VideoItem, WatchProgressRecord } from '../types/fansub';
import { formatPlayerTime } from '../utils/playerUtils';

interface HeroBannerProps {
  heroVideos: VideoItem[];
  categories?: CategoryItem[];
  uiLang: UiLanguage;
  watchProgressMap: Record<string, WatchProgressRecord>;
  onPlay: (video: VideoItem) => void;
  onMoreInfo: (video: VideoItem) => void;
}

export const HeroBanner: React.FC<HeroBannerProps> = ({
  heroVideos,
  categories = [],
  uiLang,
  watchProgressMap,
  onPlay,
  onMoreInfo,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [imgError, setImgError] = useState(false);
  const copy = getCopy(uiLang);

  useEffect(() => {
    setActiveIndex(0);
  }, [heroVideos.length]);

  useEffect(() => {
    setImgError(false);
  }, [activeIndex, heroVideos]);

  useEffect(() => {
    if (heroVideos.length <= 1) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % heroVideos.length);
    }, 9000);
    return () => window.clearInterval(timer);
  }, [heroVideos.length]);

  const video = heroVideos[activeIndex] ?? heroVideos[0];
  if (!video) return null;

  const title = uiLang === 'th' && video.titleTh ? video.titleTh : video.title;
  const description = uiLang === 'th' && video.descriptionTh ? video.descriptionTh : video.description;
  const bannerSrc = video.heroBannerUrl || video.thumbnailUrl;
  const subLabels = video.subtitles.map((s) => s.label).join(' / ') || 'SUB';
  const savedProgress = watchProgressMap[video.id];
  const matchedCat = categories.find((c) => c.slug === video.category);
  const categoryLabel = matchedCat
    ? uiLang === 'th'
      ? matchedCat.nameTh || matchedCat.name
      : matchedCat.name
    : video.category;

  return (
    <section className="relative w-full min-h-[62svh] sm:min-h-[76vh] lg:min-h-[86vh] flex items-end overflow-hidden bg-[#070E0B]">
      {/* Cinematic Backdrop Cover */}
      <div className="absolute inset-0">
        {!imgError ? (
          <img
            src={bannerSrc}
            alt={title}
            fetchPriority="high"
            decoding="async"
            onError={() => setImgError(true)}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center transition-opacity duration-500"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#1C3129] via-[#0F1B17] to-[#070E0B]" />
        )}

        {/* Midnight Pine & Warm Holiday Directional Scrims */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-[#0A1310] via-[#0A1310]/68 to-transparent"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0A1310] via-[#0A1310]/45 to-[#070E0B]/48"
        />
      </div>

      {/* Hero Content */}
      <div className="relative z-10 w-full max-w-[1440px] mx-auto px-4 sm:px-8 pb-10 sm:pb-24 pt-20 sm:pt-28">
        <div className="max-w-2xl space-y-3 sm:space-y-5">
          {video.isFansubOriginal && (
            <div className="flex items-center gap-2 text-[11px] sm:text-xs tracking-[0.18em] font-semibold text-[#F2D98D]">
              <Snowflake className="w-3.5 h-3.5 text-[#E5C158] shrink-0" aria-hidden="true" />
              <span>{copy.fansubOriginal}</span>
            </div>
          )}

          <h1
            className="text-2xl sm:text-5xl lg:text-[3.5rem] font-bold text-[#FAF5EB] leading-[1.1] tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            {title}
          </h1>

          {/* Unboxed Metadata Row */}
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-[#B9C4BD] font-medium">
            <span className="font-mono-tabular text-[#FAF5EB]">{video.releaseYear}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono-tabular">{video.durationLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#FAF5EB]/90">{subLabels}</span>
            <span aria-hidden="true">·</span>
            <span>{categoryLabel}</span>
          </div>

          <p className="text-sm sm:text-base text-[#B9C4BD] leading-relaxed line-clamp-3 max-w-xl">
            {description}
          </p>

          {/* Actions — full balanced row on phones */}
          <div className="flex items-center gap-2.5 sm:gap-3 pt-1.5 sm:pt-2">
            <button
              type="button"
              onMouseEnter={() => contentService.prefetchVideoSubtitles(video, uiLang)}
              onClick={() => onPlay(video)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-3 sm:px-6 sm:py-3 bg-[#C81E3A] hover:bg-[#A2162F] text-[#FAF5EB] font-semibold text-sm sm:text-base rounded shadow-[0_8px_24px_rgba(200,30,58,0.32)] transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
            >
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-[#FAF5EB]" />
              <span>
                {savedProgress
                  ? `${copy.resume} (${formatPlayerTime(savedProgress.currentTime)})`
                  : copy.play}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onMoreInfo(video)}
              className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 px-4 py-3 sm:px-6 sm:py-3 bg-[#12201B]/80 hover:bg-[#1C3129] text-[#FAF5EB] border border-[#E5C158]/25 backdrop-blur-sm font-semibold text-sm sm:text-base rounded transition-colors duration-150 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
            >
              <Info className="w-4 h-4 sm:w-5 sm:h-5 text-[#E5C158]" />
              <span>{copy.moreInfo}</span>
            </button>
          </div>
        </div>

        {/* Hero Slide Indicator if multiple hero videos */}
        {heroVideos.length > 1 && (
          <div className="mt-7 sm:mt-8 flex items-center gap-2" role="tablist" aria-label="Featured Hero Switcher">
            {heroVideos.map((hv, idx) => (
              <button
                key={hv.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={`Show featured video: ${hv.title}`}
                onClick={() => setActiveIndex(idx)}
                className={`h-1 rounded-sm transition-all duration-200 ${
                  idx === activeIndex
                    ? 'w-8 bg-gradient-to-r from-[#C81E3A] to-[#E5C158]'
                    : 'w-4 bg-white/30 hover:bg-white/55'
                }`}
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
};
