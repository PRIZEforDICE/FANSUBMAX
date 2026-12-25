import React, { useRef, useState } from 'react';
import {
  calculateScrubRatio,
  findActiveSubtitleCue,
  formatHoverCuePreview,
  formatPlayerTime,
  formatRemainingTime,
} from '../../utils/playerUtils';
import type { SubtitleCue } from '../../utils/subtitleUtils';

interface PlayerTimelineProps {
  currentTime: number;
  duration: number;
  bufferedEnd: number;
  isRotatedFullscreen: boolean;
  cues: SubtitleCue[];
  subTimeOffset: number;
  showRemainingTime: boolean;
  onToggleTimeMode: () => void;
  onSeek: (nextSeconds: number) => void;
  showElapsedLabel: string;
  showRemainingLabel: string;
}

/**
 * Signature Netflix-style scrubber bar with expanding hover track, circular knob,
 * floating timestamp & subtitle preview tooltip, and clickable remaining/elapsed readout.
 */
export const PlayerTimeline: React.FC<PlayerTimelineProps> = ({
  currentTime,
  duration,
  bufferedEnd,
  isRotatedFullscreen,
  cues,
  subTimeOffset,
  showRemainingTime,
  onToggleTimeMode,
  onSeek,
  showElapsedLabel,
  showRemainingLabel,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const isSeekingRef = useRef(false);
  const [isHovered, setIsHovered] = useState(false);
  const [hoverRatio, setHoverRatio] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const progressPercent =
    safeDuration > 0 ? Math.min(100, Math.max(0, (currentTime / safeDuration) * 100)) : 0;
  const bufferedPercent =
    safeDuration > 0 ? Math.min(100, Math.max(0, (bufferedEnd / safeDuration) * 100)) : 0;

  const getRatioFromPointer = (clientX: number, clientY: number) => {
    const bar = trackRef.current;
    if (!bar) return 0;
    return calculateScrubRatio(clientX, clientY, bar.getBoundingClientRect(), isRotatedFullscreen);
  };

  const previewTime = hoverRatio !== null && safeDuration > 0 ? hoverRatio * safeDuration : null;
  const previewSubtitle =
    previewTime !== null && cues.length > 0
      ? formatHoverCuePreview(findActiveSubtitleCue(cues, previewTime + subTimeOffset))
      : '';

  const activeVisualRatio = hoverRatio ?? 0;
  const tooltipLeftPercent = Math.min(94, Math.max(6, activeVisualRatio * 100));

  const timeDisplayText = showRemainingTime
    ? formatRemainingTime(currentTime, safeDuration)
    : `${formatPlayerTime(currentTime)} / ${formatPlayerTime(safeDuration)}`;

  return (
    <div className="flex items-center gap-3 sm:gap-4 w-full">
      <div
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="Seek video position"
        aria-valuemin={0}
        aria-valuemax={Math.round(safeDuration || 100)}
        aria-valuenow={Math.round(currentTime)}
        onPointerEnter={(e) => {
          if (e.pointerType !== 'touch') {
            setIsHovered(true);
          }
        }}
        onPointerLeave={() => {
          if (!isSeekingRef.current) {
            setIsHovered(false);
            setHoverRatio(null);
          }
        }}
        onPointerDown={(e) => {
          e.stopPropagation();
          if (!safeDuration) return;
          isSeekingRef.current = true;
          setIsDragging(true);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore synthetic pointer capture issues on iOS Safari
          }
          const ratio = getRatioFromPointer(e.clientX, e.clientY);
          setHoverRatio(ratio);
          onSeek(ratio * safeDuration);
        }}
        onPointerMove={(e) => {
          if (!safeDuration) return;
          const ratio = getRatioFromPointer(e.clientX, e.clientY);
          if (e.pointerType !== 'touch' || isSeekingRef.current) {
            setHoverRatio(ratio);
          }
          if (isSeekingRef.current) {
            onSeek(ratio * safeDuration);
          }
        }}
        onPointerUp={(e) => {
          if (!isSeekingRef.current) return;
          isSeekingRef.current = false;
          setIsDragging(false);
          try {
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
          } catch {
            // Ignore
          }
        }}
        onPointerCancel={() => {
          isSeekingRef.current = false;
          setIsDragging(false);
          setHoverRatio(null);
        }}
        className="group relative flex-1 flex items-center py-3 -my-1.5 cursor-pointer touch-none select-none focus:outline-none focus-visible:ring-1 focus-visible:ring-white/50 rounded-xs"
      >
        {/* Floating hover preview tooltip (timestamp + optional subtitle line) */}
        {(isHovered || isDragging) && previewTime !== null && (
          <div
            style={{ left: `${tooltipLeftPercent}%` }}
            className="pointer-events-none absolute bottom-full mb-1.5 -translate-x-1/2 z-50 flex flex-col items-center gap-1"
          >
            {previewSubtitle && (
              <div className="max-w-[240px] sm:max-w-xs truncate rounded bg-[#12201B]/95 border border-[#E5C158]/25 px-2.5 py-0.5 text-[11px] text-[#FAF5EB] shadow-xl backdrop-blur-md">
                {previewSubtitle}
              </div>
            )}
            <div className="rounded bg-[#070E0B]/95 px-2 py-0.5 text-[11px] font-semibold font-mono-tabular text-[#FAF5EB] shadow-xl border border-[#E5C158]/25 whitespace-nowrap">
              {formatPlayerTime(previewTime)}
            </div>
          </div>
        )}

        {/* Scrubber Track */}
        <div
          className={`relative w-full rounded-full bg-white/25 transition-[transform] duration-150 ease-out origin-center ${
            isHovered || isDragging ? 'h-1.5 scale-y-125' : 'h-1'
          }`}
        >
          {/* Buffered range */}
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-white/35"
            style={{ width: `${bufferedPercent}%` }}
          />

          {/* Hover ghost preview bar */}
          {(isHovered || isDragging) && hoverRatio !== null && (
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white/25"
              style={{ width: `${hoverRatio * 100}%` }}
            />
          )}

          {/* Active progress fill */}
          <div
            className="absolute inset-y-0 left-0 rounded-full bg-gradient-to-r from-[#C81E3A] to-[#E5C158]"
            style={{ width: `${progressPercent}%` }}
          />

          {/* Hover hairline marker */}
          {(isHovered || isDragging) && hoverRatio !== null && (
            <div
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-[2px] h-3 bg-[#FAF5EB]/90 rounded-full pointer-events-none"
              style={{ left: `${hoverRatio * 100}%` }}
            />
          )}
        </div>

        {/* Circular Christmas champagne-gold scrubber thumb */}
        <div
          style={{ left: `${progressPercent}%` }}
          className={`pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#F2D98D] shadow-[0_0_0_4px_rgba(229,193,88,0.28)] transition-transform duration-150 ease-out ${
            isHovered || isDragging ? 'w-4 h-4 sm:w-[18px] sm:h-[18px] scale-100' : 'w-3.5 h-3.5 scale-90'
          }`}
        />
      </div>

      {/* Right-aligned clickable remaining / elapsed time */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleTimeMode();
        }}
        title={showRemainingTime ? showElapsedLabel : showRemainingLabel}
        aria-label={showRemainingTime ? showElapsedLabel : showRemainingLabel}
        className="font-mono-tabular text-xs sm:text-sm font-medium text-white/90 hover:text-white transition-colors whitespace-nowrap shrink-0 min-w-[44px] sm:min-w-[52px] text-right cursor-pointer"
      >
        {timeDisplayText}
      </button>
    </div>
  );
};
