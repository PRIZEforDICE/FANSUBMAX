import { Play, X } from 'lucide-react';
import React from 'react';
import type { UiLanguage, VideoItem } from '../../types/fansub';
import { formatPlayerTime } from '../../utils/playerUtils';

interface PlayerNextCardProps {
  video: VideoItem;
  uiLang: UiLanguage;
  onPlayNext: (video: VideoItem) => void;
  onDismiss: () => void;
  labels: {
    upNext: string;
    playNext: string;
    cancel: string;
  };
}

/**
 * Floating Netflix-style "Up Next" card shown near the end of a video.
 */
export const PlayerNextCard: React.FC<PlayerNextCardProps> = ({
  video,
  uiLang,
  onPlayNext,
  onDismiss,
  labels,
}) => {
  const nextTitle = uiLang === 'th' && video.titleTh ? video.titleTh : video.title;
  const subSummary = video.subtitles.map((s) => s.label).slice(0, 2).join(' · ');

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute right-4 sm:right-8 bottom-24 sm:bottom-28 z-40 w-[min(340px,calc(100vw-2rem))] bg-[#111E19]/95 backdrop-blur-xl border border-[#E5C158]/22 rounded-lg shadow-[0_20px_50px_rgba(0,0,0,0.8)] overflow-hidden"
    >
      <div className="flex items-start justify-between px-4 pt-3 pb-2">
        <span className="text-xs font-semibold tracking-wide text-[#F2D98D]">
          {labels.upNext}
        </span>
        <button
          type="button"
          onClick={onDismiss}
          aria-label={labels.cancel}
          className="p-0.5 text-white/55 hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="px-4 pb-3 flex items-center gap-3">
        <div className="relative w-28 aspect-video rounded overflow-hidden bg-black shrink-0">
          <img
            src={video.thumbnailUrl}
            alt={nextTitle}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          {video.durationSeconds > 0 && (
            <span className="absolute bottom-1 right-1 px-1 py-0.5 rounded-xs bg-black/80 text-[10px] font-mono-tabular text-[#FAF5EB]">
              {formatPlayerTime(video.durationSeconds)}
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-1">
          <p className="text-sm font-semibold text-[#FAF5EB] line-clamp-2 leading-snug">
            {nextTitle}
          </p>
          {subSummary && (
            <p className="text-[11px] text-[#B9C4BD] truncate">{subSummary}</p>
          )}
        </div>
      </div>

      <div className="px-4 pb-3.5 flex items-center gap-2">
        <button
          type="button"
          onClick={() => onPlayNext(video)}
          className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 bg-[#C81E3A] hover:bg-[#A2162F] text-[#FAF5EB] text-xs font-bold rounded transition-colors"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>{labels.playNext}</span>
        </button>
        <button
          type="button"
          onClick={onDismiss}
          className="px-3 py-2 bg-white/10 hover:bg-white/18 text-white/90 text-xs font-medium rounded transition-colors"
        >
          {labels.cancel}
        </button>
      </div>
    </div>
  );
};
