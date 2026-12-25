import React, { useState } from 'react';
import { Info, Play } from 'lucide-react';
import { getCopy } from '../i18n/translations';
import { UiLanguage, VideoItem, WatchProgressRecord } from '../types/fansub';

interface VideoCardProps {
  video: VideoItem;
  uiLang: UiLanguage;
  progress?: WatchProgressRecord;
  onPlay: (video: VideoItem) => void;
  onMoreInfo: (video: VideoItem) => void;
  variant?: 'carousel' | 'grid';
}

export const VideoCard: React.FC<VideoCardProps> = ({
  video,
  uiLang,
  progress,
  onPlay,
  onMoreInfo,
  variant = 'carousel',
}) => {
  const [imgError, setImgError] = useState(false);
  const copy = getCopy(uiLang);

  const title = uiLang === 'th' && video.titleTh ? video.titleTh : video.title;
  const subSummary = video.subtitles.map((s) => s.label).slice(0, 2).join(' · ') || 'SUB';
  const progressPercent =
    progress && progress.duration > 0
      ? Math.min(100, Math.max(3, (progress.currentTime / progress.duration) * 100))
      : 0;

  return (
    <article
      className={`group relative flex flex-col bg-[#12201B] ring-1 ring-white/6 hover:ring-[#E5C158]/40 rounded overflow-hidden transition-all duration-200 ease-out md:hover:scale-[1.03] hover:z-20 focus-within:z-20 ${
        variant === 'carousel'
          ? 'w-[78vw] max-w-[290px] sm:max-w-none sm:w-[290px] md:w-[310px] shrink-0 snap-start'
          : 'w-full'
      }`}
    >
      {/* 16:9 Cover Thumbnail */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => onMoreInfo(video)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onMoreInfo(video);
          }
        }}
        aria-label={`${title} — ${copy.moreInfo}`}
        className="relative aspect-video w-full overflow-hidden bg-[#070E0B] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
      >
        {!imgError ? (
          <img
            src={video.thumbnailUrl}
            alt={title}
            loading="lazy"
            decoding="async"
            onError={() => setImgError(true)}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full bg-gradient-to-br from-[#1C3129] via-[#0F1B17] to-[#070E0B] flex items-center justify-center p-4 text-center">
            <span className="text-xs font-medium text-[#B9C4BD] line-clamp-2">{title}</span>
          </div>
        )}

        {/* Bottom scrim on hover */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#070E0B]/92 via-transparent to-transparent opacity-40 group-hover:opacity-90 transition-opacity duration-200"
        />

        {/* Top-left NEW marker */}
        {video.isNew && (
          <span className="absolute top-2.5 left-2.5 px-1.5 py-0.5 text-[10px] font-bold tracking-wider bg-[#C81E3A] text-[#FAF5EB] rounded-xs shadow-sm">
            {copy.newLabel}
          </span>
        )}

        {/* Top-right Duration */}
        <span className="absolute top-2.5 right-2.5 px-1.5 py-0.5 text-[11px] font-mono-tabular font-medium bg-[#070E0B]/85 text-[#FAF5EB]/95 rounded-xs">
          {video.durationLabel}
        </span>

        {/* Hover Quick Actions (Desktop) */}
        <div className="absolute inset-x-3 bottom-3 flex items-center justify-between opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity duration-150">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlay(video);
            }}
            aria-label={`${copy.play}: ${title}`}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#C81E3A] hover:bg-[#A2162F] text-[#FAF5EB] text-xs font-semibold rounded transition-colors"
          >
            <Play className="w-3.5 h-3.5 fill-[#FAF5EB]" />
            <span>{copy.play}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onMoreInfo(video);
            }}
            aria-label={`${copy.moreInfo}: ${title}`}
            className="inline-flex items-center justify-center w-8 h-8 bg-[#0A1310]/85 hover:bg-[#E5C158] hover:text-[#070E0B] text-[#FAF5EB] border border-[#E5C158]/35 rounded transition-colors"
          >
            <Info className="w-4 h-4" />
          </button>
        </div>

        {/* Resume Progress Bar */}
        {progressPercent > 0 && (
          <div className="absolute bottom-0 inset-x-0 h-1 bg-white/20">
            <div
              className="h-full bg-gradient-to-r from-[#C81E3A] to-[#E5C158]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        )}
      </div>

      {/* Card Body */}
      <div className="p-3.5 flex flex-col justify-between gap-1.5 flex-1">
        <button
          type="button"
          onClick={() => onMoreInfo(video)}
          className="text-left focus:outline-none"
        >
          <h3 className="text-sm font-semibold text-[#FAF5EB] group-hover:text-[#F2D98D] leading-snug line-clamp-1 transition-colors">
            {title}
          </h3>
        </button>

        <div className="flex items-center justify-between gap-2 text-xs text-[#B9C4BD]">
          <span className="truncate">{subSummary}</span>
          <span className="font-mono-tabular shrink-0">{video.releaseYear}</span>
        </div>
      </div>
    </article>
  );
};
