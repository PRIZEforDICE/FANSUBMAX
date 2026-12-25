import React from 'react';
import { formatPlayerTime } from '../../utils/playerUtils';

interface PlayerPauseOverlayProps {
  visible: boolean;
  eyebrow: string;
  title: string;
  description?: string;
  releaseDate?: string;
  durationSeconds: number;
  category?: string;
  subtitleLabels: string[];
  translatorCredit?: string;
  pausedLabel: string;
}

/**
 * Cinematic Netflix-style "You're watching" overlay shown when the video is paused.
 * Uses unboxed typography with clean separators and a measured left vignette scrim.
 */
export const PlayerPauseOverlay: React.FC<PlayerPauseOverlayProps> = ({
  visible,
  eyebrow,
  title,
  description,
  releaseDate,
  durationSeconds,
  category,
  subtitleLabels,
  translatorCredit,
  pausedLabel,
}) => {
  const metaParts: string[] = [];
  if (releaseDate) metaParts.push(releaseDate);
  if (durationSeconds > 0) metaParts.push(formatPlayerTime(durationSeconds));
  if (category) metaParts.push(category);
  if (subtitleLabels.length > 0) metaParts.push(subtitleLabels.slice(0, 2).join(' / '));

  return (
    <div
      aria-hidden={!visible}
      className={`pointer-events-none absolute inset-0 z-20 flex flex-col justify-center transition-opacity duration-300 ease-out ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      {/* Left cinematic reading scrim */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/82 via-black/48 to-transparent" />

      {/* Left-aligned title & context stack */}
      <div className="relative z-10 max-w-xl px-6 sm:px-14 md:px-20 pb-20 sm:pb-24 space-y-2.5 sm:space-y-3.5 [@media(max-height:500px)]:hidden">
        <p className="text-xs sm:text-sm font-medium tracking-wide text-white/75">
          {eyebrow}
        </p>

        <h2 className="font-display text-2xl sm:text-4xl md:text-5xl font-bold text-white leading-[1.08] tracking-tight text-balance">
          {title}
        </h2>

        {metaParts.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs sm:text-sm text-white/70 font-medium">
            {metaParts.map((part, idx) => (
              <React.Fragment key={`${part}-${idx}`}>
                {idx > 0 && <span aria-hidden="true" className="text-white/35">·</span>}
                <span className={idx <= 1 ? 'font-mono-tabular' : undefined}>{part}</span>
              </React.Fragment>
            ))}
          </div>
        )}

        {description && (
          <p className="text-xs sm:text-sm md:text-[15px] text-white/80 leading-relaxed line-clamp-3 max-w-lg pt-1">
            {description}
          </p>
        )}

        {translatorCredit && (
          <p className="text-[11px] sm:text-xs text-white/55 pt-1">
            {translatorCredit}
          </p>
        )}
      </div>

      {/* Subtle bottom-right "Paused" text matching Netflix */}
      <div className="hidden sm:block absolute bottom-28 right-12 z-10 text-sm font-medium tracking-wide text-white/75 [@media(max-height:500px)]:hidden">
        {pausedLabel}
      </div>
    </div>
  );
};
