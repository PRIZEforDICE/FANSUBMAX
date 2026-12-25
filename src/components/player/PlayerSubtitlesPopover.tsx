import { Check, X } from 'lucide-react';
import React, { useState } from 'react';
import type { SubtitleTrack } from '../../types/fansub';

export type SubtitleSizeKey = 'sm' | 'md' | 'lg' | 'xl';
export type SubtitleBgPreset = 'none' | 'dark' | 'solid' | 'purple';

export interface SubtitleStyleConfig {
  fontSize: SubtitleSizeKey;
  textOpacity: number;
  bgPreset: SubtitleBgPreset;
  bgOpacity: number;
}

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyleConfig = {
  fontSize: 'md',
  textOpacity: 1,
  bgPreset: 'dark',
  bgOpacity: 0.78,
};

const FONT_SIZE_CLASSES: Record<SubtitleSizeKey, string> = {
  sm: 'subtitle-size-sm',
  md: 'subtitle-size-md',
  lg: 'subtitle-size-lg',
  xl: 'subtitle-size-xl',
};

interface PlayerSubtitlesPopoverProps {
  tracks: SubtitleTrack[];
  activeTrackId: string;
  onSelectTrack: (trackId: string) => void;
  subStyle: SubtitleStyleConfig;
  onChangeStyle: (next: SubtitleStyleConfig) => void;
  subtitleBoxStyle: React.CSSProperties;
  subTimeOffset: number;
  onChangeOffset: (nextOffset: number) => void;
  onClose: () => void;
  initialTab?: 'tracks' | 'appearance';
  labels: {
    subtitles: string;
    subtitleOff: string;
    noSubtitlesAvailable: string;
    tabTracks: string;
    tabAppearance: string;
    subtitleSize: string;
    subtitleTextOpacity: string;
    subtitleBackground: string;
    subtitleBgOpacity: string;
    bgNone: string;
    bgDark: string;
    bgSolid: string;
    bgPurple: string;
    resetStyle: string;
    subSyncLabel: string;
    subtitlePreviewSample: string;
  };
}

/**
 * Netflix-inspired Subtitles & Appearance popover combining track switching,
 * visual appearance styling, and sync offset in one calm, tabbed dark surface.
 */
export const PlayerSubtitlesPopover: React.FC<PlayerSubtitlesPopoverProps> = ({
  tracks,
  activeTrackId,
  onSelectTrack,
  subStyle,
  onChangeStyle,
  subtitleBoxStyle,
  subTimeOffset,
  onChangeOffset,
  onClose,
  initialTab = 'tracks',
  labels,
}) => {
  const [tab, setTab] = useState<'tracks' | 'appearance'>(initialTab);

  return (
    <div
      role="dialog"
      aria-label={labels.subtitles}
      className="absolute bottom-[calc(100%+4.25rem)] right-0 w-[min(330px,calc(100vw-1.5rem))] max-h-[min(72vh,520px)] overflow-y-auto bg-[#111E19]/96 backdrop-blur-xl border border-[#E5C158]/20 rounded-lg shadow-[0_24px_60px_rgba(0,0,0,0.85)] z-50"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Header + Tabs */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-3 pb-2 border-b border-white/10">
        <div className="flex items-center gap-4" role="tablist" aria-label={labels.subtitles}>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'tracks'}
            onClick={() => setTab('tracks')}
            className={`relative z-10 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'tracks' ? 'text-white' : 'text-white/55 hover:text-white/85'
            }`}
          >
            {labels.tabTracks}
            {tab === 'tracks' && (
              <span className="pointer-events-none absolute inset-x-0 -bottom-[9px] h-[2px] bg-[#E5C158] rounded-full" />
            )}
          </button>
          {tracks.length > 0 && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === 'appearance'}
              onClick={() => setTab('appearance')}
              className={`relative z-10 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === 'appearance' ? 'text-white' : 'text-white/55 hover:text-white/85'
              }`}
            >
              {labels.tabAppearance}
              {tab === 'appearance' && (
                <span className="pointer-events-none absolute inset-x-0 -bottom-[9px] h-[2px] bg-[#E5C158] rounded-full" />
              )}
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="p-1.5 text-white/55 hover:text-white transition-colors rounded cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {tab === 'tracks' ? (
        <div className="py-2">
          <button
            type="button"
            onClick={() => {
              onSelectTrack('off');
              onClose();
            }}
            className={`w-full flex items-center justify-between px-4 py-2.5 text-sm transition-colors ${
              activeTrackId === 'off'
                ? 'text-white font-semibold bg-white/8'
                : 'text-white/70 hover:text-white hover:bg-white/6'
            }`}
          >
            <span>{labels.subtitleOff}</span>
            {activeTrackId === 'off' && <Check className="w-4 h-4 text-[#E5C158] shrink-0" />}
          </button>

          {tracks.length === 0 ? (
            <p className="px-4 py-3 text-xs text-white/45">{labels.noSubtitlesAvailable}</p>
          ) : (
            tracks.map((track) => {
              const isActive = activeTrackId === track.id;
              return (
                <button
                  key={track.id}
                  type="button"
                  onClick={() => {
                    onSelectTrack(track.id);
                    onClose();
                  }}
                  className={`w-full flex items-center justify-between px-4 py-2.5 text-sm transition-colors ${
                    isActive
                      ? 'text-white font-semibold bg-white/8'
                      : 'text-white/70 hover:text-white hover:bg-white/6'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <span className="truncate">{track.label}</span>
                    <span className="text-[11px] font-mono-tabular text-white/40 uppercase shrink-0">
                      {track.format}
                    </span>
                  </span>
                  {isActive && <Check className="w-4 h-4 text-[#E5C158] shrink-0" />}
                </button>
              );
            })
          )}
        </div>
      ) : (
        <div className="p-3.5 space-y-3">
          {/* Font Size */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-white/70">{labels.subtitleSize}</span>
              <button
                type="button"
                onClick={() => {
                  onChangeStyle(DEFAULT_SUBTITLE_STYLE);
                  onChangeOffset(0);
                }}
                className="text-xs text-[#F2D98D] hover:text-[#FAF5EB] transition-colors"
              >
                {labels.resetStyle}
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1 p-1 bg-black/50 rounded-md">
              {(['sm', 'md', 'lg', 'xl'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onChangeStyle({ ...subStyle, fontSize: sz })}
                  className={`py-1.5 text-xs font-semibold uppercase rounded transition-colors ${
                    subStyle.fontSize === sz
                      ? 'bg-[#C81E3A] text-[#FAF5EB]'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          {/* Text Opacity */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70">{labels.subtitleTextOpacity}</span>
              <span className="font-mono-tabular text-white/90">
                {Math.round(subStyle.textOpacity * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0.4}
              max={1}
              step={0.05}
              value={subStyle.textOpacity}
              onChange={(e) =>
                onChangeStyle({ ...subStyle, textOpacity: Number(e.target.value) })
              }
              className="w-full accent-[#E5C158] cursor-pointer"
            />
          </div>

          {/* Background Style */}
          <div className="space-y-2">
            <span className="block text-xs font-medium text-white/70">
              {labels.subtitleBackground}
            </span>
            <div className="grid grid-cols-4 gap-1 p-1 bg-black/50 rounded-md">
              {(
                [
                  ['none', labels.bgNone],
                  ['dark', labels.bgDark],
                  ['solid', labels.bgSolid],
                  ['purple', labels.bgPurple],
                ] as const
              ).map(([preset, label]) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() =>
                    onChangeStyle({
                      ...subStyle,
                      bgPreset: preset,
                      bgOpacity:
                        preset === 'solid'
                          ? 1
                          : preset === 'none'
                            ? subStyle.bgOpacity
                            : subStyle.bgOpacity === 0
                              ? 0.78
                              : subStyle.bgOpacity,
                    })
                  }
                  className={`py-1.5 px-1 text-[11px] font-medium rounded truncate transition-colors ${
                    subStyle.bgPreset === preset
                      ? 'bg-[#C81E3A] text-[#FAF5EB]'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Background Opacity */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-white/70">{labels.subtitleBgOpacity}</span>
              <span className="font-mono-tabular text-white/90">
                {subStyle.bgPreset === 'none' ? '0%' : `${Math.round(subStyle.bgOpacity * 100)}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={subStyle.bgPreset === 'none' ? 0 : subStyle.bgOpacity}
              onChange={(e) => {
                const val = Number(e.target.value);
                onChangeStyle({
                  ...subStyle,
                  bgPreset:
                    val === 0
                      ? 'none'
                      : subStyle.bgPreset === 'none'
                        ? 'dark'
                        : subStyle.bgPreset,
                  bgOpacity: val,
                });
              }}
              className="w-full accent-[#E5C158] cursor-pointer"
            />
          </div>

          {/* Timing Offset */}
          <div className="flex items-center justify-between text-xs pt-2 border-t border-white/10">
            <span className="text-white/70">{labels.subSyncLabel}</span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onChangeOffset(Number((subTimeOffset - 0.5).toFixed(1)))}
                className="px-2 py-1 bg-black/50 hover:bg-white/10 rounded font-mono-tabular text-white/80 hover:text-white transition-colors"
              >
                -0.5s
              </button>
              <span className="font-mono-tabular text-white w-11 text-center">
                {subTimeOffset > 0 ? `+${subTimeOffset}s` : `${subTimeOffset}s`}
              </span>
              <button
                type="button"
                onClick={() => onChangeOffset(Number((subTimeOffset + 0.5).toFixed(1)))}
                className="px-2 py-1 bg-black/50 hover:bg-white/10 rounded font-mono-tabular text-white/80 hover:text-white transition-colors"
              >
                +0.5s
              </button>
            </div>
          </div>

          {/* Live Preview */}
          <div className="flex justify-center items-center bg-[#09090B] rounded-md px-3 py-3 min-h-[54px]">
            <span
              className={`font-subtitle px-2.5 py-1 rounded font-semibold text-center leading-snug ${FONT_SIZE_CLASSES[subStyle.fontSize]}`}
              style={subtitleBoxStyle}
            >
              {labels.subtitlePreviewSample}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
