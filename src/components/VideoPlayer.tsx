import Hls from 'hls.js';
import {
  ArrowLeft,
  Captions,
  Check,
  Gauge,
  Maximize,
  Minimize,
  Pause,
  PictureInPicture2,
  Play,
  RotateCcw,
  RotateCw,
  Scan,
  Settings,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCopy } from '../i18n/translations';
import { contentService } from '../services/contentService';
import { SubtitleTrack, UiLanguage, VideoItem } from '../types/fansub';
import {
  clampSeekTime,
  findActiveSubtitleCue,
  formatPlayerTime,
  shouldShowNextVideoPrompt,
} from '../utils/playerUtils';
import {
  extractYouTubeVideoId,
  formatTimecode,
  parseSubtitleCues,
  resolveEmbedUrl,
  SubtitleCue,
} from '../utils/subtitleUtils';
import { SkipBack10Icon, SkipForward10Icon } from './player/PlayerIcons';
import { PlayerNextCard } from './player/PlayerNextCard';
import { PlayerPauseOverlay } from './player/PlayerPauseOverlay';
import {
  DEFAULT_SUBTITLE_STYLE,
  PlayerSubtitlesPopover,
  SubtitleSizeKey,
  SubtitleStyleConfig,
} from './player/PlayerSubtitlesPopover';
import { PlayerTimeline } from './player/PlayerTimeline';

interface YTPlayerInstance {
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getVideoLoadedFraction: () => number;
  getPlayerState: () => number;
  setVolume: (volume: number) => void;
  mute: () => void;
  unMute: () => void;
  isMuted: () => boolean;
  setPlaybackRate: (rate: number) => void;
  setSize?: (width: number, height: number) => YTPlayerInstance;
  getAvailableQualityLevels?: () => string[];
  getPlaybackQuality?: () => string;
  setPlaybackQuality?: (suggestedQuality: string) => void;
  unloadModule?: (moduleName: string) => void;
  setOption?: (module: string, option: string, value: unknown) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      videoId: string;
      width?: string | number;
      height?: string | number;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: (event: { target: YTPlayerInstance }) => void;
        onStateChange?: (event: { data: number; target: YTPlayerInstance }) => void;
        onApiChange?: (event: { target: YTPlayerInstance }) => void;
        onPlaybackQualityChange?: (event: { data: string; target: YTPlayerInstance }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState?: {
    UNSTARTED: number;
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
    __fansubYtApiPromise?: Promise<YTNamespace>;
  }
}

function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required'));
  }
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (window.__fansubYtApiPromise) {
    return window.__fansubYtApiPromise;
  }

  window.__fansubYtApiPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingCb = window.onYouTubeIframeAPIReady;
    const timeoutId = window.setTimeout(() => {
      window.__fansubYtApiPromise = undefined;
      reject(new Error('YouTube IFrame API load timeout'));
    }, 8000);

    window.onYouTubeIframeAPIReady = () => {
      window.clearTimeout(timeoutId);
      if (typeof existingCb === 'function') {
        try {
          existingCb();
        } catch {
          // Ignore callback error
        }
      }
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        window.__fansubYtApiPromise = undefined;
        reject(new Error('YouTube IFrame API unavailable'));
      }
    };

    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]'
    );
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => {
        window.clearTimeout(timeoutId);
        window.__fansubYtApiPromise = undefined;
        reject(new Error('Failed to load YouTube IFrame API'));
      };
      document.head.appendChild(script);
    }
  });

  return window.__fansubYtApiPromise;
}

interface VideoPlayerProps {
  video: VideoItem;
  uiLang: UiLanguage;
  nextVideo?: VideoItem | null;
  variant?: 'modal' | 'page';
  onPlayNext?: (video: VideoItem) => void;
  onBack: () => void;
  onProgressUpdated: () => void;
}

const SUBTITLE_STYLE_STORAGE_KEY = 'fansub_subtitle_style_v1';

function loadSavedSubtitleStyle(): SubtitleStyleConfig {
  try {
    const raw = localStorage.getItem(SUBTITLE_STYLE_STORAGE_KEY);
    if (!raw) return DEFAULT_SUBTITLE_STYLE;
    const parsed = JSON.parse(raw) as Partial<SubtitleStyleConfig>;
    return {
      fontSize:
        parsed.fontSize === 'sm' ||
        parsed.fontSize === 'md' ||
        parsed.fontSize === 'lg' ||
        parsed.fontSize === 'xl'
          ? parsed.fontSize
          : DEFAULT_SUBTITLE_STYLE.fontSize,
      textOpacity:
        typeof parsed.textOpacity === 'number'
          ? Math.min(1, Math.max(0.4, parsed.textOpacity))
          : DEFAULT_SUBTITLE_STYLE.textOpacity,
      bgPreset:
        parsed.bgPreset === 'none' ||
        parsed.bgPreset === 'dark' ||
        parsed.bgPreset === 'solid' ||
        parsed.bgPreset === 'purple'
          ? parsed.bgPreset
          : DEFAULT_SUBTITLE_STYLE.bgPreset,
      bgOpacity:
        typeof parsed.bgOpacity === 'number'
          ? Math.min(1, Math.max(0, parsed.bgOpacity))
          : DEFAULT_SUBTITLE_STYLE.bgOpacity,
    };
  } catch {
    return DEFAULT_SUBTITLE_STYLE;
  }
}

const PLAYBACK_RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

interface QualityOption {
  id: string;
  label: string;
  shortLabel: string;
  hlsLevel?: number;
  ytQuality?: string;
}

const YT_QUALITY_META: Record<
  string,
  { label: string; shortLabel: string; order: number; width: number; height: number }
> = {
  highres: { label: '2160p+ (4K+)', shortLabel: '4K+', order: 90, width: 3840, height: 2160 },
  hd2160: { label: '2160p (4K)', shortLabel: '4K', order: 80, width: 3840, height: 2160 },
  hd1440: { label: '1440p (2K)', shortLabel: '1440p', order: 70, width: 2560, height: 1440 },
  hd1080: { label: '1080p (HD)', shortLabel: '1080p', order: 60, width: 1920, height: 1080 },
  hd720: { label: '720p (HD)', shortLabel: '720p', order: 50, width: 1280, height: 720 },
  large: { label: '480p', shortLabel: '480p', order: 40, width: 854, height: 480 },
  medium: { label: '360p', shortLabel: '360p', order: 30, width: 640, height: 360 },
  small: { label: '240p', shortLabel: '240p', order: 20, width: 426, height: 240 },
  tiny: { label: '144p', shortLabel: '144p', order: 10, width: 256, height: 144 },
};

function formatResolutionMeta(height: number, bitrate = 0): { label: string; shortLabel: string } {
  if (height >= 2160) {
    return { label: `${height}p (4K)`, shortLabel: '4K' };
  }
  if (height >= 1440) {
    return { label: `${height}p (2K)`, shortLabel: `${height}p` };
  }
  if (height > 0) {
    return { label: `${height}p`, shortLabel: `${height}p` };
  }
  const kbps = `${Math.round(bitrate / 1000)}kbps`;
  return { label: kbps, shortLabel: kbps };
}

interface WebKitVideoElement extends HTMLVideoElement {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
  webkitSupportsFullscreen?: boolean;
}

function detectIsIos(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return (
    /iPad|iPhone|iPod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  );
}

const FONT_SIZE_CLASSES: Record<SubtitleSizeKey, string> = {
  sm: 'subtitle-size-sm',
  md: 'subtitle-size-md',
  lg: 'subtitle-size-lg',
  xl: 'subtitle-size-xl',
};

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  video,
  uiLang,
  nextVideo = null,
  variant = 'modal',
  onPlayNext,
  onBack,
  onProgressUpdated,
}) => {
  const isPageMode = variant === 'page';
  const containerRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const ytMountRef = useRef<HTMLDivElement>(null);
  const ytPlayerRef = useRef<YTPlayerInstance | null>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const hlsRef = useRef<Hls | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const pauseInfoTimerRef = useRef<number | null>(null);
  const skipTimerRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ time: number; side: 'left' | 'right' } | null>(null);
  const lastPointerTypeRef = useRef<string>('mouse');

  const copy = getCopy(uiLang);
  const title = uiLang === 'th' && video.titleTh ? video.titleTh : video.title;
  const description =
    uiLang === 'th' && video.descriptionTh ? video.descriptionTh : video.description;
  const subtitleLabels = useMemo(
    () => video.subtitles.map((s) => s.label),
    [video.subtitles]
  );

  const isEmbed = video.sourceType === 'embed';
  const ytVideoId = useMemo(
    () => (isEmbed ? extractYouTubeVideoId(video.videoUrl) : null),
    [isEmbed, video.videoUrl]
  );
  const isYouTube = isEmbed && Boolean(ytVideoId);
  const isGenericEmbed = isEmbed && !ytVideoId;

  const isIos = useMemo(() => detectIsIos(), []);
  const [iosNativeYtMode, setIosNativeYtMode] = useState(false);
  const [isNativeIosVideoFs, setIsNativeIosVideoFs] = useState(false);
  const [ytReady, setYtReady] = useState(false);
  const [ytApiFallback, setYtApiFallback] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasEnded, setHasEnded] = useState(false);
  const [hasPlayedOnce, setHasPlayedOnce] = useState(false);
  const [showPauseInfo, setShowPauseInfo] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [volumeHovered, setVolumeHovered] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(video.durationSeconds || 0);
  const [bufferedEnd, setBufferedEnd] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isViewportFullscreen, setIsViewportFullscreen] = useState(false);
  const [isRotatedFullscreen, setIsRotatedFullscreen] = useState(false);
  const [fillScreen, setFillScreen] = useState(false);
  const [showRemainingTime, setShowRemainingTime] = useState(true);
  const [nextPromptDismissed, setNextPromptDismissed] = useState(false);
  const [nextBtnHovered, setNextBtnHovered] = useState(false);
  const [skipFeedback, setSkipFeedback] = useState<{
    direction: 'back' | 'forward';
    id: number;
  } | null>(null);
  const [viewportSize, setViewportSize] = useState<{
    width: number;
    height: number;
    offsetLeft: number;
    offsetTop: number;
  }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
    offsetLeft: 0,
    offsetTop: 0,
  }));
  const [stageSize, setStageSize] = useState<{ width: number; height: number }>(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));
  const [controlsVisible, setControlsVisible] = useState(true);
  const [openMenu, setOpenMenu] = useState<
    'subtitles' | 'subtitleStyle' | 'speed' | 'quality' | null
  >(null);
  const [qualityOptions, setQualityOptions] = useState<QualityOption[]>([]);
  const [activeQualityId, setActiveQualityId] = useState<string>('auto');
  const activeQualityIdRef = useRef<string>('auto');
  const durationRef = useRef(video.durationSeconds || 0);
  const currentTimeRef = useRef(0);
  const volumeRef = useRef(0.9);
  const isMutedRef = useRef(false);
  const playbackRateRef = useRef(1);
  const onProgressUpdatedRef = useRef(onProgressUpdated);
  const activeTrackIdRef = useRef<string>('off');
  const [actualQualityLabel, setActualQualityLabel] = useState<string>('');
  const [resumedBanner, setResumedBanner] = useState<number | null>(null);
  const [mediaError, setMediaError] = useState<string | null>(null);

  // Generic embed fallback timer + fine subtitle sync offset
  const [embedTimerRunning, setEmbedTimerRunning] = useState(false);
  const [subTimeOffset, setSubTimeOffset] = useState(0);

  // Customizable subtitle appearance state (persisted in LocalStorage)
  const [subStyle, setSubStyle] = useState<SubtitleStyleConfig>(() =>
    loadSavedSubtitleStyle()
  );

  useEffect(() => {
    try {
      localStorage.setItem(SUBTITLE_STYLE_STORAGE_KEY, JSON.stringify(subStyle));
    } catch {
      // Ignore storage errors
    }
  }, [subStyle]);

  // Pick initial subtitle matching current UI language, or first available track
  const initialTrackId = useMemo(() => {
    if (video.subtitles.length === 0) return 'off';
    const matching = video.subtitles.find((s) => s.lang === uiLang);
    return matching?.id ?? video.subtitles[0].id;
  }, [video.subtitles, uiLang]);

  const [activeTrackId, setActiveTrackId] = useState<string>(initialTrackId);
  const [parsedCues, setParsedCues] = useState<SubtitleCue[]>([]);

  useEffect(() => {
    setActiveTrackId(initialTrackId);
  }, [video.id, initialTrackId]);

  const pipSupported =
    !isEmbed &&
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    Boolean(document.pictureInPictureEnabled);

  const embedSrc = useMemo(
    () => (isEmbed ? resolveEmbedUrl(video.videoUrl) : ''),
    [isEmbed, video.videoUrl]
  );

  // Lock background page vertical/horizontal scroll while modal player or CSS fullscreen is active
  useEffect(() => {
    if (isPageMode && !isViewportFullscreen && !isRotatedFullscreen) return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
    };
  }, [isPageMode, isViewportFullscreen, isRotatedFullscreen]);

  const disableYouTubeCaptions = useCallback((player: YTPlayerInstance) => {
    try {
      player.setOption?.('captions', 'track', {});
      player.unloadModule?.('captions');
      player.unloadModule?.('cc');
    } catch {
      // Ignore if module has not initialized yet
    }
  }, []);

  const syncYouTubeQualities = useCallback(
    (player: YTPlayerInstance) => {
      try {
        const rawLevels = player.getAvailableQualityLevels?.() ?? [];
        const knownCodes = rawLevels.filter((q) => q !== 'auto' && Boolean(YT_QUALITY_META[q]));
        const fallbackCodes = ['hd2160', 'hd1440', 'hd1080', 'hd720', 'large', 'medium', 'small'];
        const codesToUse = Array.from(new Set([...knownCodes, ...fallbackCodes]));

        const sortedCodes = codesToUse.sort(
          (a, b) => (YT_QUALITY_META[b]?.order ?? 0) - (YT_QUALITY_META[a]?.order ?? 0)
        );

        const options: QualityOption[] = [
          {
            id: 'auto',
            label: copy.qualityAuto,
            shortLabel: copy.qualityAuto,
            ytQuality: 'default',
          },
          ...sortedCodes.map((code) => ({
            id: code,
            label: YT_QUALITY_META[code]?.label ?? code,
            shortLabel: YT_QUALITY_META[code]?.shortLabel ?? code,
            ytQuality: code,
          })),
        ];

        setQualityOptions(options);

        const currentQ = player.getPlaybackQuality?.();
        if (currentQ && YT_QUALITY_META[currentQ]) {
          setActualQualityLabel(YT_QUALITY_META[currentQ].shortLabel);
        }
      } catch {
        // Ignore bridge errors
      }
    },
    [copy.qualityAuto]
  );

  useEffect(() => {
    setActiveQualityId('auto');
    setActualQualityLabel('');
    setQualityOptions([]);
    setIosNativeYtMode(false);
    setHasEnded(false);
    setHasPlayedOnce(false);
    setShowPauseInfo(false);
    setNextPromptDismissed(false);
    setCurrentTime(0);
    setBufferedEnd(0);
    setDuration(video.durationSeconds || 0);
    setOpenMenu(null);
    setMediaError(null);
  }, [video.id, video.durationSeconds]);

  useEffect(() => {
    durationRef.current = duration;
  }, [duration]);

  useEffect(() => {
    currentTimeRef.current = currentTime;
  }, [currentTime]);

  useEffect(() => {
    volumeRef.current = volume;
  }, [volume]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    playbackRateRef.current = playbackRate;
  }, [playbackRate]);

  useEffect(() => {
    onProgressUpdatedRef.current = onProgressUpdated;
  }, [onProgressUpdated]);

  useEffect(() => {
    activeTrackIdRef.current = activeTrackId;
  }, [activeTrackId]);

  // Keep exact visible viewport dimensions & offsets synced (handles iOS Safari / Chrome mobile bar transitions)
  useEffect(() => {
    const syncViewport = () => {
      const vv = window.visualViewport;
      const width = Math.round(vv?.width ?? window.innerWidth);
      const height = Math.round(vv?.height ?? window.innerHeight);
      const offsetLeft = Math.round(vv?.offsetLeft ?? 0);
      const offsetTop = Math.round(vv?.offsetTop ?? 0);
      if (width > 0 && height > 0) {
        setViewportSize({ width, height, offsetLeft, offsetTop });
      }
    };
    syncViewport();
    window.addEventListener('resize', syncViewport);
    window.addEventListener('orientationchange', syncViewport);
    window.visualViewport?.addEventListener('resize', syncViewport);
    window.visualViewport?.addEventListener('scroll', syncViewport);
    return () => {
      window.removeEventListener('resize', syncViewport);
      window.removeEventListener('orientationchange', syncViewport);
      window.visualViewport?.removeEventListener('resize', syncViewport);
      window.visualViewport?.removeEventListener('scroll', syncViewport);
    };
  }, []);

  // Measure video stage local box (clientWidth/clientHeight remain pre-transform even when CSS-rotated 90deg)
  useEffect(() => {
    const updateStageSize = () => {
      const el = stageRef.current;
      if (!el) return;
      if (el.clientWidth > 0 && el.clientHeight > 0) {
        setStageSize({ width: el.clientWidth, height: el.clientHeight });
      }
    };

    updateStageSize();
    const rafId = window.requestAnimationFrame(updateStageSize);
    const el = stageRef.current;
    const observer =
      typeof ResizeObserver !== 'undefined' && el
        ? new ResizeObserver(() => updateStageSize())
        : null;
    if (observer && el) {
      observer.observe(el);
    }
    window.addEventListener('resize', updateStageSize);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', updateStageSize);
    };
  }, [isRotatedFullscreen, isViewportFullscreen, isFullscreen, isYouTube, viewportSize]);

  const ytScaleLayout = useMemo(() => {
    if (!isYouTube) return null;
    if (activeQualityId === 'auto' && !fillScreen) return null;
    if (stageSize.width <= 0 || stageSize.height <= 0) return null;

    let iframeWidth: number;
    let iframeHeight: number;
    if (activeQualityId === 'auto') {
      iframeWidth = Math.max(1280, Math.round(stageSize.width));
      iframeHeight = Math.round((iframeWidth * 9) / 16);
    } else {
      const meta = YT_QUALITY_META[activeQualityId];
      if (!meta) return null;
      const dpr =
        meta.height < 1080 && typeof window !== 'undefined'
          ? Math.min(2, window.devicePixelRatio || 1)
          : 1;
      iframeWidth = Math.max(256, Math.round(meta.width / dpr));
      iframeHeight = Math.max(144, Math.round(meta.height / dpr));
    }

    const targetRatio = iframeWidth / iframeHeight;
    const stageRatio = stageSize.width / stageSize.height;

    if (fillScreen) {
      const scale = Math.max(stageSize.width / iframeWidth, stageSize.height / iframeHeight);
      return {
        displayWidth: stageSize.width,
        displayHeight: stageSize.height,
        iframeWidth,
        iframeHeight,
        scale,
      };
    }

    const displayWidth =
      stageRatio > targetRatio ? stageSize.height * targetRatio : stageSize.width;
    const displayHeight =
      stageRatio > targetRatio ? stageSize.height : stageSize.width / targetRatio;
    const scale = displayWidth / iframeWidth;

    return { displayWidth, displayHeight, iframeWidth, iframeHeight, scale };
  }, [isYouTube, activeQualityId, fillScreen, stageSize]);

  useEffect(() => {
    activeQualityIdRef.current = activeQualityId;
  }, [activeQualityId]);

  useEffect(() => {
    if (!isYouTube || !ytReady || !ytPlayerRef.current) return;
    const iframe = ytMountRef.current?.querySelector('iframe');
    if (ytScaleLayout) {
      try {
        if (iframe) {
          iframe.style.width = `${ytScaleLayout.iframeWidth}px`;
          iframe.style.height = `${ytScaleLayout.iframeHeight}px`;
        }
        ytPlayerRef.current.setSize?.(ytScaleLayout.iframeWidth, ytScaleLayout.iframeHeight);
      } catch {
        // Ignore
      }
    } else if (iframe) {
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.removeAttribute('width');
      iframe.removeAttribute('height');
    }
  }, [isYouTube, ytReady, ytScaleLayout]);

  // Initialize official YouTube IFrame Player API for seamless auto-synced subtitles
  // (On iOS native fullscreen mode, mounts with playsinline=0 & controls=1 so tapping opens iOS AVPlayer directly)
  useEffect(() => {
    if (!isYouTube || !ytVideoId) return;

    let cancelled = false;
    setYtReady(false);
    setYtApiFallback(false);
    setMediaError(null);
    setIsPlaying(false);
    setIsBuffering(false);

    const startAt = Math.max(0, Math.floor(currentTimeRef.current));

    loadYouTubeIframeApi()
      .then((YT) => {
        if (cancelled || !ytMountRef.current) return;

        ytMountRef.current.innerHTML = '';
        const playerNode = document.createElement('div');
        playerNode.className = 'w-full h-full';
        ytMountRef.current.appendChild(playerNode);

        const player = new YT.Player(playerNode, {
          videoId: ytVideoId,
          width: '100%',
          height: '100%',
          playerVars: {
            rel: 0,
            modestbranding: 1,
            playsinline: iosNativeYtMode ? 0 : 1,
            controls: iosNativeYtMode ? 1 : 0,
            disablekb: iosNativeYtMode ? 0 : 1,
            fs: iosNativeYtMode ? 1 : 0,
            iv_load_policy: 3,
            cc_load_policy: 0,
            enablejsapi: 1,
            origin: window.location.origin,
            ...(startAt > 2 ? { start: startAt } : {}),
          },
          events: {
            onReady: (event) => {
              if (cancelled) return;
              const target = event.target;
              ytPlayerRef.current = target;
              setYtReady(true);
              disableYouTubeCaptions(target);
              syncYouTubeQualities(target);

              const iframe = ytMountRef.current?.querySelector('iframe');
              if (iframe) {
                iframe.setAttribute('allowfullscreen', 'true');
                iframe.setAttribute('playsinline', iosNativeYtMode ? '0' : '1');
                iframe.setAttribute('webkit-playsinline', iosNativeYtMode ? '0' : '1');
                iframe.setAttribute(
                  'allow',
                  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen'
                );
              }

              const ytDuration = target.getDuration?.();
              if (typeof ytDuration === 'number' && Number.isFinite(ytDuration) && ytDuration > 0) {
                setDuration(ytDuration);
              }

              try {
                target.setVolume?.(Math.round(volumeRef.current * 100));
                if (isMutedRef.current) {
                  target.mute?.();
                }
                target.setPlaybackRate?.(playbackRateRef.current);
              } catch {
                // Ignore bridge timing errors on older mobile WebViews
              }

              if (!iosNativeYtMode && startAt <= 2) {
                const saved = contentService.getWatchProgress(video.id);
                const effectiveDur =
                  typeof ytDuration === 'number' && Number.isFinite(ytDuration) && ytDuration > 0
                    ? ytDuration
                    : video.durationSeconds;
                if (
                  saved &&
                  saved.currentTime > 2 &&
                  (!effectiveDur || saved.currentTime < effectiveDur - 2)
                ) {
                  try {
                    target.seekTo(saved.currentTime, true);
                  } catch {
                    // Ignore
                  }
                  setCurrentTime(saved.currentTime);
                  setResumedBanner(saved.currentTime);
                  window.setTimeout(() => setResumedBanner(null), 6000);
                }
              } else if (startAt > 2) {
                try {
                  target.seekTo(startAt, true);
                } catch {
                  // Ignore
                }
              }

              try {
                target.playVideo();
              } catch {
                // Browser requires explicit click if autoplay blocked
              }
            },
            onApiChange: (event) => {
              if (!cancelled) {
                disableYouTubeCaptions(event.target);
                syncYouTubeQualities(event.target);
              }
            },
            onPlaybackQualityChange: (event) => {
              if (cancelled) return;
              const q = event.data;
              if (q && YT_QUALITY_META[q]) {
                setActualQualityLabel(YT_QUALITY_META[q].shortLabel);
              }
              syncYouTubeQualities(event.target);
            },
            onStateChange: (event) => {
              if (cancelled) return;
              const state = event.data;
              const target = event.target;
              if (state === 1 || state === 3 || state === 5) {
                disableYouTubeCaptions(target);
                if (activeQualityIdRef.current !== 'auto') {
                  try {
                    target.setPlaybackQuality?.(activeQualityIdRef.current);
                  } catch {
                    // Ignore
                  }
                }
                syncYouTubeQualities(target);
              }
              // -1 unstarted, 0 ended, 1 playing, 2 paused, 3 buffering, 5 cued
              setIsPlaying(state === 1);
              if (state === 1) {
                setHasPlayedOnce(true);
                setHasEnded(false);
              } else if (state === 0) {
                setHasEnded(true);
              }
              setIsBuffering(state === 3);

              let t = 0;
              let d = 0;
              try {
                t = target.getCurrentTime();
                d = target.getDuration();
              } catch {
                return;
              }
              if (Number.isFinite(t)) {
                setCurrentTime(t);
              }
              if (Number.isFinite(d) && d > 0) {
                setDuration(d);
              }
              if (state === 0 || state === 2) {
                const dur = Number.isFinite(d) && d > 0 ? d : durationRef.current;
                if (Number.isFinite(t) && dur > 0) {
                  contentService.saveWatchProgress(video.id, t, dur);
                  onProgressUpdatedRef.current();
                }
              }
            },
            onError: () => {
              if (!cancelled) {
                setMediaError(
                  'Unable to load this YouTube video. Embedding may be restricted by the uploader.'
                );
              }
            },
          },
        });

        ytPlayerRef.current = player;
      })
      .catch(() => {
        if (!cancelled) {
          setYtApiFallback(true);
        }
      });

    return () => {
      cancelled = true;
      if (ytPlayerRef.current) {
        try {
          ytPlayerRef.current.destroy();
        } catch {
          // Ignore destroy error
        }
        ytPlayerRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isYouTube, ytVideoId, video.id, iosNativeYtMode]);

  // High-frequency ~30fps time sync for YouTube and HTML5 video so HH:MM:SS:FF ticks smoothly
  const lastYtTimeRef = useRef(0);
  const lastYtPerfRef = useRef(0);

  useEffect(() => {
    if (isYouTube && !ytReady) return;
    if (isGenericEmbed || ytApiFallback) return;

    if (!isPlaying) {
      if (isYouTube && ytPlayerRef.current && ytReady) {
        try {
          const t = ytPlayerRef.current.getCurrentTime();
          if (Number.isFinite(t)) {
            lastYtTimeRef.current = t;
            lastYtPerfRef.current = performance.now();
            setCurrentTime(t);
          }
          const d = ytPlayerRef.current.getDuration();
          if (Number.isFinite(d) && d > 0) {
            setDuration(d);
            const frac = ytPlayerRef.current.getVideoLoadedFraction();
            if (Number.isFinite(frac) && frac >= 0) {
              setBufferedEnd(frac * d);
            }
          }
        } catch {
          // Ignore transient bridge error
        }
      }
      return;
    }

    lastYtPerfRef.current = performance.now();
    let rafId = 0;
    let lastRenderPerf = 0;

    const tick = (now: number) => {
      if (!document.hidden && now - lastRenderPerf >= 32) {
        lastRenderPerf = now;
        if (isYouTube && ytPlayerRef.current) {
          try {
            const rawT = ytPlayerRef.current.getCurrentTime();
            if (Number.isFinite(rawT)) {
              if (Math.abs(rawT - lastYtTimeRef.current) > 0.001) {
                lastYtTimeRef.current = rawT;
                lastYtPerfRef.current = now;
                setCurrentTime(rawT);
              } else {
                const elapsed = ((now - lastYtPerfRef.current) / 1000) * playbackRate;
                setCurrentTime(rawT + Math.min(0.25, Math.max(0, elapsed)));
              }
            }
            const d = ytPlayerRef.current.getDuration();
            if (Number.isFinite(d) && d > 0) {
              setDuration(d);
              const frac = ytPlayerRef.current.getVideoLoadedFraction();
              if (Number.isFinite(frac) && frac >= 0) {
                setBufferedEnd(frac * d);
              }
            }
            const q = ytPlayerRef.current.getPlaybackQuality?.();
            if (q && YT_QUALITY_META[q]) {
              setActualQualityLabel((prev) =>
                prev === YT_QUALITY_META[q].shortLabel ? prev : YT_QUALITY_META[q].shortLabel
              );
            }
          } catch {
            // Ignore transient bridge error
          }
        } else if (videoRef.current) {
          setCurrentTime(videoRef.current.currentTime);
        }
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isYouTube, ytReady, isGenericEmbed, ytApiFallback, isPlaying, playbackRate]);

  // Fallback postMessage + manual timer for generic embeds or when YT API script is blocked
  useEffect(() => {
    if (!isGenericEmbed && !ytApiFallback) return;

    const onMessage = (event: MessageEvent) => {
      if (typeof event.data !== 'string') return;
      try {
        const msg = JSON.parse(event.data) as {
          event?: string;
          info?: { currentTime?: number; playerState?: number };
        };
        if (msg.event === 'infoDelivery' && msg.info) {
          if (typeof msg.info.currentTime === 'number') {
            setCurrentTime(msg.info.currentTime);
          }
          if (typeof msg.info.playerState === 'number') {
            setEmbedTimerRunning(msg.info.playerState === 1);
          }
        }
      } catch {
        // Ignore unrelated frames
      }
    };

    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isGenericEmbed, ytApiFallback]);

  useEffect(() => {
    if ((!isGenericEmbed && !ytApiFallback) || !embedTimerRunning) return;
    const interval = window.setInterval(() => {
      setCurrentTime((t) => t + 0.1);
    }, 100);
    return () => window.clearInterval(interval);
  }, [isGenericEmbed, ytApiFallback, embedTimerRunning]);

  // Load & parse SRT/WebVTT subtitle cues whenever activeTrackId changes (with one transient retry for mobile networks)
  useEffect(() => {
    let cancelled = false;
    let retryTimer: number | null = null;

    async function loadCues(attempt = 0) {
      if (activeTrackId === 'off') {
        setParsedCues([]);
        return;
      }
      const track: SubtitleTrack | undefined = video.subtitles.find(
        (s) => s.id === activeTrackId
      );
      if (!track) {
        setParsedCues([]);
        return;
      }

      if (track.content) {
        setParsedCues(parseSubtitleCues(track.content));
        return;
      }

      if (track.url) {
        try {
          const cues = await contentService.fetchSubtitleCues(track.url);
          if (!cancelled) {
            setParsedCues(cues);
          }
        } catch {
          if (cancelled) return;
          if (attempt < 1) {
            retryTimer = window.setTimeout(() => {
              if (!cancelled) {
                void loadCues(attempt + 1);
              }
            }, 800);
          } else {
            setParsedCues([]);
          }
        }
      }
    }

    void loadCues(0);
    return () => {
      cancelled = true;
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
      }
    };
  }, [activeTrackId, video.subtitles]);

  // Active cue text for official-style subtitle overlay (handles exact handoffs & stacked cues)
  const effectiveSubTime = currentTime + subTimeOffset;
  const activeSubtitleText = useMemo(() => {
    if (activeTrackId === 'off') return '';
    return findActiveSubtitleCue(parsedCues, effectiveSubTime);
  }, [activeTrackId, parsedCues, effectiveSubTime]);

  // Compute inline style for customizable subtitle box
  const subtitleBoxStyle = useMemo<React.CSSProperties>(() => {
    let backgroundColor = 'transparent';
    if (subStyle.bgPreset === 'dark') {
      backgroundColor = `rgba(8, 8, 8, ${subStyle.bgOpacity})`;
    } else if (subStyle.bgPreset === 'solid') {
      backgroundColor = `rgba(0, 0, 0, ${Math.max(0.85, subStyle.bgOpacity)})`;
    } else if (subStyle.bgPreset === 'purple') {
      backgroundColor = `rgba(34, 16, 63, ${subStyle.bgOpacity})`;
    }

    return {
      color: `rgba(255, 255, 255, ${subStyle.textOpacity})`,
      backgroundColor,
      textShadow:
        subStyle.bgPreset === 'none' || subStyle.bgOpacity < 0.35
          ? '0 2px 6px rgba(0, 0, 0, 0.98), 0 0 3px rgba(0, 0, 0, 0.95)'
          : '0 1px 2px rgba(0, 0, 0, 0.7)',
    };
  }, [subStyle]);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      if (isPlaying && !openMenu) {
        setControlsVisible(false);
      }
    }, 2800);
  }, [isPlaying, openMenu]);

  useEffect(() => {
    revealControls();
    return () => {
      if (idleTimerRef.current) window.clearTimeout(idleTimerRef.current);
    };
  }, [revealControls]);

  // Show Netflix-style "You're watching" overlay smoothly after pausing
  useEffect(() => {
    if (pauseInfoTimerRef.current) {
      window.clearTimeout(pauseInfoTimerRef.current);
      pauseInfoTimerRef.current = null;
    }

    if (
      !isPlaying &&
      hasPlayedOnce &&
      !hasEnded &&
      !isBuffering &&
      !mediaError &&
      !openMenu &&
      !iosNativeYtMode
    ) {
      pauseInfoTimerRef.current = window.setTimeout(() => {
        setShowPauseInfo(true);
      }, 650);
    } else {
      setShowPauseInfo(false);
    }

    return () => {
      if (pauseInfoTimerRef.current) {
        window.clearTimeout(pauseInfoTimerRef.current);
      }
    };
  }, [isPlaying, hasPlayedOnce, hasEnded, isBuffering, mediaError, openMenu, iosNativeYtMode]);

  useEffect(() => {
    return () => {
      if (skipTimerRef.current) window.clearTimeout(skipTimerRef.current);
    };
  }, []);

  // Setup HTML5 video source (MP4 or HLS via hls.js)
  useEffect(() => {
    if (isEmbed) return;
    const videoEl = videoRef.current;
    if (!videoEl) return;

    setMediaError(null);
    if (hlsRef.current) {
      hlsRef.current.destroy();
      hlsRef.current = null;
    }

    const isHls =
      video.sourceType === 'hls' || video.videoUrl.toLowerCase().includes('.m3u8');

    if (isHls) {
      // On iOS Safari / WebKit, prefer native HLS so AVPlayer fullscreen, AirPlay & subtitles work seamlessly
      const canPlayNativeHls = Boolean(videoEl.canPlayType('application/vnd.apple.mpegurl'));
      if (isIos && canPlayNativeHls) {
        videoEl.src = video.videoUrl;
      } else if (Hls.isSupported()) {
        const hls = new Hls({ enableWorker: true });
        hlsRef.current = hls;
        hls.loadSource(video.videoUrl);
        hls.attachMedia(videoEl);
        hls.on(Hls.Events.MANIFEST_PARSED, (_evt, data) => {
          const levels = data.levels ?? hls.levels ?? [];
          const mapped = levels
            .map((lvl, idx) => ({
              idx,
              height: lvl.height || 0,
              bitrate: lvl.bitrate || 0,
            }))
            .sort((a, b) => b.height - a.height || b.bitrate - a.bitrate);

          const deduped: typeof mapped = [];
          const seenHeights = new Set<number>();
          for (const item of mapped) {
            if (item.height > 0 && seenHeights.has(item.height)) continue;
            if (item.height > 0) seenHeights.add(item.height);
            deduped.push(item);
          }

          const options: QualityOption[] = [
            {
              id: 'auto',
              label: copy.qualityAuto,
              shortLabel: copy.qualityAuto,
              hlsLevel: -1,
            },
            ...deduped.map((item) => {
              const meta = formatResolutionMeta(item.height, item.bitrate);
              return {
                id: String(item.idx),
                label: meta.label,
                shortLabel: meta.shortLabel,
                hlsLevel: item.idx,
              };
            }),
          ];
          setQualityOptions(options);
        });
        hls.on(Hls.Events.LEVEL_SWITCHED, (_evt, data) => {
          const lvl = hls.levels[data.level];
          if (lvl) {
            setActualQualityLabel(formatResolutionMeta(lvl.height || 0, lvl.bitrate || 0).shortLabel);
          }
        });
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal) {
            if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
              hls.startLoad();
            } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
              hls.recoverMediaError();
            } else {
              setMediaError('Unable to load HLS stream. Check the stream URL or CORS settings.');
            }
          }
        });
      } else if (canPlayNativeHls) {
        videoEl.src = video.videoUrl;
      } else {
        setMediaError('HLS playback is not supported in this browser.');
      }
    } else {
      videoEl.src = video.videoUrl;
    }

    return () => {
      if (hlsRef.current) {
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [isEmbed, isIos, video.id, video.sourceType, video.videoUrl, copy.qualityAuto]);

  // Helper to sync HTML5 <track> modes by track id.
  // Inline uses 'hidden' on the active track so iOS Safari preloads & parses VTT cues immediately
  // without rendering duplicate native captions; native iOS AVPlayer fullscreen switches to 'showing'.
  const syncNativeTrackModes = useCallback((showInNativeFs: boolean, targetTrackId?: string) => {
    const el = videoRef.current;
    if (!el) return;
    const desiredId = targetTrackId ?? activeTrackIdRef.current;
    const trackEls = el.querySelectorAll('track');
    trackEls.forEach((trackEl) => {
      const textTrack = trackEl.track;
      if (!textTrack) return;
      const trackId = trackEl.getAttribute('data-track-id');
      if (desiredId !== 'off' && trackId === desiredId) {
        textTrack.mode = showInNativeFs ? 'showing' : 'hidden';
      } else {
        textTrack.mode = 'disabled';
      }
    });
  }, []);

  useEffect(() => {
    if (isEmbed) return;
    syncNativeTrackModes(isNativeIosVideoFs, activeTrackId);
  }, [isEmbed, video.id, video.subtitles, activeTrackId, isNativeIosVideoFs, syncNativeTrackModes]);

  // Listen to native iOS <video> fullscreen lifecycle (webkitbeginfullscreen / webkitendfullscreen)
  useEffect(() => {
    if (isEmbed) return;
    const el = videoRef.current as WebKitVideoElement | null;
    if (!el) return;

    const onBeginNativeFs = () => {
      setIsNativeIosVideoFs(true);
      setIsFullscreen(true);
      syncNativeTrackModes(true);
    };

    const onEndNativeFs = () => {
      setIsNativeIosVideoFs(false);
      setIsFullscreen(false);
      syncNativeTrackModes(false);
      setCurrentTime(el.currentTime);
      setIsPlaying(!el.paused);
      if (el.duration > 0) {
        contentService.saveWatchProgress(video.id, el.currentTime, el.duration);
        onProgressUpdatedRef.current();
      }
    };

    const onTrackAdded = () => {
      syncNativeTrackModes(Boolean(el.webkitDisplayingFullscreen));
    };

    el.addEventListener('webkitbeginfullscreen', onBeginNativeFs);
    el.addEventListener('webkitendfullscreen', onEndNativeFs);
    el.textTracks?.addEventListener('addtrack', onTrackAdded);
    return () => {
      el.removeEventListener('webkitbeginfullscreen', onBeginNativeFs);
      el.removeEventListener('webkitendfullscreen', onEndNativeFs);
      el.textTracks?.removeEventListener('addtrack', onTrackAdded);
    };
  }, [isEmbed, video.id, video.subtitles, syncNativeTrackModes]);

  // Resume playback from LocalStorage + autoplay safely for MP4/HLS
  const handleLoadedMetadata = () => {
    const el = videoRef.current;
    if (!el) return;
    setDuration(el.duration || video.durationSeconds || 0);
    el.volume = volume;
    el.muted = isMuted;
    el.playbackRate = playbackRate;
    syncNativeTrackModes(isNativeIosVideoFs);

    const isHls =
      video.sourceType === 'hls' || video.videoUrl.toLowerCase().includes('.m3u8');
    if (!isHls && el.videoHeight > 0) {
      const meta = formatResolutionMeta(el.videoHeight);
      setQualityOptions([
        {
          id: 'source',
          label: `${meta.label} (${copy.qualitySource})`,
          shortLabel: meta.shortLabel,
        },
      ]);
      setActiveQualityId('source');
      setActualQualityLabel(meta.shortLabel);
    }

    const saved = contentService.getWatchProgress(video.id);
    if (saved && saved.currentTime > 2 && saved.currentTime < (el.duration || saved.duration) - 2) {
      el.currentTime = saved.currentTime;
      setCurrentTime(saved.currentTime);
      setResumedBanner(saved.currentTime);
      window.setTimeout(() => setResumedBanner(null), 6000);
    }

    el.play().catch(() => {
      setIsPlaying(false);
    });
  };

  // Persist watch progress to LocalStorage (works for both MP4/HLS and YouTube)
  const persistProgress = useCallback(() => {
    if (isYouTube && ytPlayerRef.current && ytReady) {
      try {
        const t = ytPlayerRef.current.getCurrentTime();
        const d = ytPlayerRef.current.getDuration() || duration;
        if (Number.isFinite(t) && Number.isFinite(d) && d > 0) {
          contentService.saveWatchProgress(video.id, t, d);
          onProgressUpdated();
        }
      } catch {
        // Ignore
      }
      return;
    }

    const el = videoRef.current;
    if (!el || isEmbed) return;
    contentService.saveWatchProgress(video.id, el.currentTime, el.duration || duration);
    onProgressUpdated();
  }, [video.id, duration, isEmbed, isYouTube, ytReady, onProgressUpdated]);

  useEffect(() => {
    if (isGenericEmbed) return;
    const interval = window.setInterval(persistProgress, 2500);
    return () => {
      window.clearInterval(interval);
      persistProgress();
    };
  }, [isGenericEmbed, persistProgress]);

  const togglePlay = useCallback(() => {
    if (isYouTube) {
      const player = ytPlayerRef.current;
      if (!player || !ytReady) return;
      try {
        const state = player.getPlayerState();
        if (state === 1) {
          player.pauseVideo();
          persistProgress();
        } else {
          setIsBuffering(true);
          player.playVideo();
          window.setTimeout(() => {
            try {
              if (ytPlayerRef.current && ytPlayerRef.current.getPlayerState() !== 3) {
                setIsBuffering(false);
              }
            } catch {
              setIsBuffering(false);
            }
          }, 1500);
        }
      } catch {
        setIsBuffering(false);
      }
      revealControls();
      return;
    }

    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => undefined);
    } else {
      el.pause();
      persistProgress();
    }
    revealControls();
  }, [isYouTube, ytReady, persistProgress, revealControls]);

  const seekToTime = useCallback(
    (nextSeconds: number) => {
      const clamped = clampSeekTime(nextSeconds, duration);
      setCurrentTime(clamped);
      if (hasEnded && duration > 0 && clamped < duration - 0.5) {
        setHasEnded(false);
      }

      if (isYouTube && ytPlayerRef.current && ytReady) {
        try {
          ytPlayerRef.current.seekTo(clamped, true);
        } catch {
          // Ignore
        }
        revealControls();
        return;
      }

      if (videoRef.current) {
        videoRef.current.currentTime = clamped;
      }
      revealControls();
    },
    [duration, hasEnded, isYouTube, ytReady, revealControls]
  );

  const seekBy = useCallback(
    (deltaSeconds: number, withFeedback = true) => {
      let baseTime = currentTime;
      if (isYouTube && ytPlayerRef.current && ytReady) {
        try {
          baseTime = ytPlayerRef.current.getCurrentTime();
        } catch {
          baseTime = currentTime;
        }
      } else if (videoRef.current) {
        baseTime = videoRef.current.currentTime;
      }
      seekToTime(baseTime + deltaSeconds);

      if (withFeedback) {
        if (skipTimerRef.current) window.clearTimeout(skipTimerRef.current);
        setSkipFeedback({
          direction: deltaSeconds < 0 ? 'back' : 'forward',
          id: Date.now(),
        });
        skipTimerRef.current = window.setTimeout(() => {
          setSkipFeedback(null);
        }, 680);
      }
    },
    [currentTime, isYouTube, ytReady, seekToTime]
  );

  const toggleMute = useCallback(() => {
    if (isYouTube && ytPlayerRef.current && ytReady) {
      try {
        const nextMuted = !isMuted;
        if (nextMuted) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
          if (volume === 0) {
            setVolume(0.9);
            ytPlayerRef.current.setVolume(90);
          }
        }
        setIsMuted(nextMuted);
      } catch {
        // Ignore
      }
      revealControls();
      return;
    }

    const el = videoRef.current;
    if (!el) return;
    const nextMuted = !el.muted;
    el.muted = nextMuted;
    setIsMuted(nextMuted);
    revealControls();
  }, [isMuted, isYouTube, ytReady, volume, revealControls]);

  const handleVolumeChange = (val: number) => {
    setVolume(val);
    const muted = val === 0;
    setIsMuted(muted);

    if (isYouTube && ytPlayerRef.current && ytReady) {
      try {
        ytPlayerRef.current.setVolume(Math.round(val * 100));
        if (muted) {
          ytPlayerRef.current.mute();
        } else {
          ytPlayerRef.current.unMute();
        }
      } catch {
        // Ignore
      }
      return;
    }

    const el = videoRef.current;
    if (!el) return;
    el.volume = val;
    el.muted = muted;
  };

  const handleSpeedChange = (rate: number) => {
    setPlaybackRate(rate);
    if (isYouTube && ytPlayerRef.current && ytReady) {
      try {
        ytPlayerRef.current.setPlaybackRate(rate);
      } catch {
        // Ignore
      }
    } else if (videoRef.current) {
      videoRef.current.playbackRate = rate;
    }
    setOpenMenu(null);
  };

  const handleQualityChange = (option: QualityOption) => {
    setActiveQualityId(option.id);
    if (isYouTube && ytPlayerRef.current && ytReady && option.ytQuality) {
      try {
        ytPlayerRef.current.setPlaybackQuality?.(option.ytQuality);
        const meta = YT_QUALITY_META[option.id];
        if (meta) {
          const dpr = meta.height < 1080 ? Math.min(2, window.devicePixelRatio || 1) : 1;
          ytPlayerRef.current.setSize?.(
            Math.max(256, Math.round(meta.width / dpr)),
            Math.max(144, Math.round(meta.height / dpr))
          );
        } else {
          const iframe = ytMountRef.current?.querySelector('iframe');
          if (iframe) {
            iframe.style.width = '100%';
            iframe.style.height = '100%';
            iframe.removeAttribute('width');
            iframe.removeAttribute('height');
          }
        }
        // Flush buffered low/high segments so YouTube switches streams immediately
        const t = ytPlayerRef.current.getCurrentTime?.();
        if (typeof t === 'number' && Number.isFinite(t) && t > 0.3 && isPlaying) {
          ytPlayerRef.current.seekTo(t, true);
        }
      } catch {
        // Ignore
      }
    } else if (hlsRef.current && typeof option.hlsLevel === 'number') {
      hlsRef.current.currentLevel = option.hlsLevel;
      hlsRef.current.nextLevel = option.hlsLevel;
      if (option.id !== 'auto') {
        setActualQualityLabel(option.shortLabel);
      }
    }
    setOpenMenu(null);
  };

  const exitAllFullscreen = useCallback(async () => {
    try {
      screen.orientation?.unlock?.();
    } catch {
      // Ignore
    }
    setIsViewportFullscreen(false);
    setIsRotatedFullscreen(false);
    setFillScreen(false);
    setIosNativeYtMode(false);
    const videoEl = videoRef.current as WebKitVideoElement | null;
    if (videoEl?.webkitDisplayingFullscreen && videoEl.webkitExitFullscreen) {
      try {
        videoEl.webkitExitFullscreen();
      } catch {
        // Ignore
      }
    }
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (doc.webkitFullscreenElement && doc.webkitExitFullscreen) {
        await doc.webkitExitFullscreen();
      }
    } catch {
      // Ignore
    }
  }, []);

  const tryLockLandscape = useCallback(async (): Promise<boolean> => {
    const orientation = screen.orientation as ScreenOrientation & {
      lock?: (orientation: string) => Promise<void>;
    };
    if (!orientation?.lock) return false;

    const attempts: Array<{ mode: 'landscape' | 'landscape-primary'; delayMs: number }> = [
      { mode: 'landscape', delayMs: 0 },
      { mode: 'landscape', delayMs: 120 },
      { mode: 'landscape-primary', delayMs: 220 },
    ];

    for (const attempt of attempts) {
      if (attempt.delayMs > 0) {
        await new Promise((r) => window.setTimeout(r, attempt.delayMs));
      }
      try {
        await orientation.lock(attempt.mode);
        return true;
      } catch {
        // Retry next strategy after browser fullscreen transition settles
      }
    }
    return false;
  }, []);

  const toggleRotateFullscreen = useCallback(async () => {
    if (isRotatedFullscreen) {
      setIsRotatedFullscreen(false);
      return;
    }
    // Prefer real browser/OS orientation lock when native fullscreen is active
    if (isFullscreen) {
      const locked = await tryLockLandscape();
      if (locked) {
        await new Promise((r) => window.setTimeout(r, 450));
        if (window.innerWidth >= window.innerHeight) {
          setIsRotatedFullscreen(false);
          return;
        }
      }
    }
    setIsRotatedFullscreen(true);
  }, [isRotatedFullscreen, isFullscreen, tryLockLandscape]);

  const toggleFullscreen = useCallback(async () => {
    const videoEl = videoRef.current as WebKitVideoElement | null;
    const container = containerRef.current as
      | (HTMLDivElement & { webkitRequestFullscreen?: () => Promise<void> | void })
      | null;
    if (!container) return;

    // On iOS MP4/HLS with NO custom subtitles, allow native AVPlayer fullscreen directly
    // (When custom fan subtitles exist, keep HTML fullscreen so subtitles + player UI stay together)
    if (isIos && !isEmbed && videoEl && video.subtitles.length === 0) {
      if (videoEl.webkitDisplayingFullscreen && videoEl.webkitExitFullscreen) {
        try {
          videoEl.webkitExitFullscreen();
        } catch {
          // Ignore
        }
        return;
      }
      if (typeof videoEl.webkitEnterFullscreen === 'function' && videoEl.readyState >= 1) {
        try {
          syncNativeTrackModes(true);
          videoEl.webkitEnterFullscreen();
          return;
        } catch {
          syncNativeTrackModes(false);
          // Fall through to standard/viewport fullscreen below
        }
      }
    }

    // On iOS for YouTube embeds with NO custom subtitles, allow native iOS player toggle
    if (isIos && isYouTube && video.subtitles.length === 0) {
      persistProgress();
      setOpenMenu(null);
      setIosNativeYtMode((prev) => !prev);
      return;
    }

    const docEl = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
    };
    const activeFsElement = document.fullscreenElement || doc.webkitFullscreenElement;

    if (activeFsElement || isViewportFullscreen || isRotatedFullscreen) {
      await exitAllFullscreen();
      return;
    }

    const isTouchMobile =
      window.matchMedia('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    let enteredNativeFs = false;
    const fsOptions: FullscreenOptions = { navigationUI: 'hide' };
    try {
      if (container.requestFullscreen) {
        try {
          await container.requestFullscreen(fsOptions);
        } catch {
          // Some mobile WebViews throw TypeError on navigationUI option
          await container.requestFullscreen();
        }
        enteredNativeFs = true;
      } else if (container.webkitRequestFullscreen) {
        await container.webkitRequestFullscreen();
        enteredNativeFs = true;
      }
    } catch {
      try {
        if (docEl.requestFullscreen) {
          try {
            await docEl.requestFullscreen(fsOptions);
          } catch {
            await docEl.requestFullscreen();
          }
          enteredNativeFs = true;
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
          enteredNativeFs = true;
        }
      } catch {
        enteredNativeFs = false;
      }
    }

    if (enteredNativeFs && isTouchMobile && window.innerHeight > window.innerWidth) {
      // Request genuine OS/browser landscape rotation only — never auto-force CSS rotate-90
      await tryLockLandscape();
    } else if (!enteredNativeFs) {
      // Clean upright viewport fullscreen fallback for iOS Safari / restricted iframes
      setIsViewportFullscreen(true);
    }
  }, [
    isIos,
    isEmbed,
    isYouTube,
    video.subtitles.length,
    isViewportFullscreen,
    isRotatedFullscreen,
    exitAllFullscreen,
    tryLockLandscape,
    persistProgress,
    syncNativeTrackModes,
  ]);

  const togglePip = async () => {
    const el = videoRef.current;
    if (!el || !pipSupported) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await el.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP errors
    }
  };

  useEffect(() => {
    const doc = document as Document & { webkitFullscreenElement?: Element | null };
    const isTouchMobile = () =>
      window.matchMedia('(pointer: coarse)').matches ||
      /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

    const onFsChange = () => {
      const fsActive = Boolean(document.fullscreenElement || doc.webkitFullscreenElement);
      setIsFullscreen(fsActive);
      if (fsActive) {
        setIsViewportFullscreen(false);
        if (isTouchMobile() && window.innerHeight > window.innerWidth) {
          void tryLockLandscape();
        }
      } else {
        setIsRotatedFullscreen(false);
        try {
          screen.orientation?.unlock?.();
        } catch {
          // Ignore
        }
      }
    };
    const onResizeOrOrientation = () => {
      // Automatically clear manual CSS rotation once the real browser rotates to landscape
      if (window.innerWidth >= window.innerHeight && isRotatedFullscreen) {
        setIsRotatedFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    document.addEventListener('webkitfullscreenchange', onFsChange);
    window.addEventListener('resize', onResizeOrOrientation);
    window.addEventListener('orientationchange', onResizeOrOrientation);
    return () => {
      document.removeEventListener('fullscreenchange', onFsChange);
      document.removeEventListener('webkitfullscreenchange', onFsChange);
      window.removeEventListener('resize', onResizeOrOrientation);
      window.removeEventListener('orientationchange', onResizeOrOrientation);
    };
  }, [isRotatedFullscreen, tryLockLandscape]);

  // Unlock orientation cleanly if user navigates away while fullscreen
  useEffect(() => {
    return () => {
      try {
        screen.orientation?.unlock?.();
      } catch {
        // Ignore
      }
    };
  }, []);

  // Keyboard shortcuts (unified across MP4/HLS and YouTube)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === 'Escape') {
        if (openMenu) {
          setOpenMenu(null);
        } else if (isViewportFullscreen || isRotatedFullscreen) {
          void exitAllFullscreen();
        } else if (!document.fullscreenElement && !isPageMode) {
          persistProgress();
          onBack();
        }
        return;
      }
      if (isGenericEmbed || ytApiFallback) return;
      if (e.key === ' ' || e.key.toLowerCase() === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekBy(-10);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekBy(10);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (e.key.toLowerCase() === 'f') {
        e.preventDefault();
        void toggleFullscreen();
      } else if (e.key.toLowerCase() === 'c' && video.subtitles.length > 0) {
        e.preventDefault();
        setActiveTrackId((prev) => (prev === 'off' ? initialTrackId : 'off'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isPageMode,
    isGenericEmbed,
    ytApiFallback,
    openMenu,
    isViewportFullscreen,
    isRotatedFullscreen,
    exitAllFullscreen,
    onBack,
    persistProgress,
    seekBy,
    toggleFullscreen,
    toggleMute,
    togglePlay,
    video.subtitles.length,
    initialTrackId,
  ]);

  // Unified Netflix-style Subtitles & Appearance Popover
  const renderSubtitleControls = () => {
    const isSubOpen = openMenu === 'subtitles' || openMenu === 'subtitleStyle';
    return (
      <div className="sm:relative">
        <button
          type="button"
          onClick={() =>
            setOpenMenu((prev) =>
              prev === 'subtitles' || prev === 'subtitleStyle' ? null : 'subtitles'
            )
          }
          aria-label={copy.subtitles}
          title={copy.subtitles}
          aria-expanded={isSubOpen}
          className={`relative inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full transition-all duration-150 hover:scale-110 ${
            isSubOpen || activeTrackId !== 'off'
              ? 'text-white'
              : 'text-white/75 hover:text-white'
          }`}
        >
          <Captions className="w-6 h-6" />
          {activeTrackId !== 'off' && (
            <span
              aria-hidden="true"
              className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-[#E5C158]"
            />
          )}
        </button>

        {isSubOpen && (
          <PlayerSubtitlesPopover
            tracks={video.subtitles}
            activeTrackId={activeTrackId}
            onSelectTrack={(trackId) => setActiveTrackId(trackId)}
            subStyle={subStyle}
            onChangeStyle={setSubStyle}
            subtitleBoxStyle={subtitleBoxStyle}
            subTimeOffset={subTimeOffset}
            onChangeOffset={setSubTimeOffset}
            onClose={() => setOpenMenu(null)}
            initialTab={openMenu === 'subtitleStyle' ? 'appearance' : 'tracks'}
            labels={{
              subtitles: copy.subtitles,
              subtitleOff: copy.subtitleOff,
              noSubtitlesAvailable: copy.noSubtitlesAvailable,
              tabTracks: copy.tabTracks,
              tabAppearance: copy.tabAppearance,
              subtitleSize: copy.subtitleSize,
              subtitleTextOpacity: copy.subtitleTextOpacity,
              subtitleBackground: copy.subtitleBackground,
              subtitleBgOpacity: copy.subtitleBgOpacity,
              bgNone: copy.bgNone,
              bgDark: copy.bgDark,
              bgSolid: copy.bgSolid,
              bgPurple: copy.bgPurple,
              resetStyle: copy.resetStyle,
              subSyncLabel: copy.subSyncLabel,
              subtitlePreviewSample: copy.subtitlePreviewSample,
            }}
          />
        )}
      </div>
    );
  };

  const selectedQualityOption = qualityOptions.find((q) => q.id === activeQualityId);
  const qualityButtonLabel =
    activeQualityId === 'auto' && actualQualityLabel
      ? actualQualityLabel
      : selectedQualityOption?.shortLabel || actualQualityLabel || copy.qualityAuto;

  const effectiveFullscreen = isFullscreen || isViewportFullscreen || isRotatedFullscreen;
  const showUnifiedPlayer = !isGenericEmbed && !ytApiFallback;
  const showNextPrompt =
    Boolean(nextVideo && onPlayNext) &&
    shouldShowNextVideoPrompt(currentTime, duration, Boolean(nextVideo), nextPromptDismissed);

  const handleTriggerPlayNext = useCallback(
    (target: VideoItem) => {
      persistProgress();
      onPlayNext?.(target);
    },
    [persistProgress, onPlayNext]
  );

  const cursorHidden = showUnifiedPlayer && isPlaying && !controlsVisible && !openMenu;

  const useFixedShell = !isPageMode || effectiveFullscreen;

  return (
    <div
      ref={containerRef}
      onMouseMove={revealControls}
      className={`${
        useFixedShell
          ? 'fixed inset-0 z-50 overscroll-none'
          : 'relative w-full h-full'
      } bg-black text-white select-none overflow-hidden ${cursorHidden ? 'cursor-none' : ''}`}
    >
      <div
        style={
          isRotatedFullscreen
            ? {
                width: `${viewportSize.height}px`,
                height: `${viewportSize.width}px`,
                left: isFullscreen
                  ? '50%'
                  : `${viewportSize.offsetLeft + viewportSize.width / 2}px`,
                top: isFullscreen
                  ? '50%'
                  : `${viewportSize.offsetTop + viewportSize.height / 2}px`,
              }
            : undefined
        }
        className={
          isRotatedFullscreen
            ? 'absolute -translate-x-1/2 -translate-y-1/2 rotate-90 bg-black text-white flex flex-col justify-center overflow-hidden'
            : 'relative w-full h-full bg-black text-white flex flex-col justify-center overflow-hidden'
        }
      >
        {/* Top Floating Bar — shown in modal/fullscreen mode, minimal eyebrow in inline page mode */}
        {(!isPageMode || effectiveFullscreen) && (
          <div
            className={`absolute top-0 inset-x-0 z-40 flex items-center justify-between gap-4 px-4 sm:px-8 pt-4 sm:pt-6 pb-14 bg-gradient-to-b from-black/85 via-black/35 to-transparent transition-opacity duration-250 ${
              controlsVisible || !showUnifiedPlayer
                ? 'opacity-100'
                : 'opacity-0 pointer-events-none'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => {
                  persistProgress();
                  void exitAllFullscreen().finally(() => onBack());
                }}
                aria-label={copy.backToBrowse}
                title={copy.backToBrowse}
                className="group inline-flex items-center justify-center w-11 h-11 rounded-full text-white/90 hover:text-white hover:bg-white/10 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158] shrink-0"
              >
                <ArrowLeft className="w-7 h-7 transition-transform duration-150 group-hover:-translate-x-0.5" />
              </button>

              <div className="min-w-0 md:hidden">
                <h2 className="text-sm font-semibold text-white truncate">{title}</h2>
              </div>
            </div>

            {video.isFansubOriginal && (
              <div className="hidden sm:flex items-center gap-2 text-[11px] tracking-[0.18em] font-semibold text-white/75 whitespace-nowrap shrink-0 pr-1">
                <span className="inline-block w-1 h-3 bg-[#E5C158]" aria-hidden="true" />
                <span>{copy.fansubOriginal}</span>
              </div>
            )}
          </div>
        )}

        {/* Resume Playback Toast */}
        {resumedBanner !== null && (
          <div
            className={`absolute left-1/2 -translate-x-1/2 z-40 flex items-center gap-2.5 sm:gap-3 max-w-[calc(100%-1.5rem)] bg-[#111E19]/92 backdrop-blur-md border border-white/12 rounded-md shadow-2xl whitespace-nowrap ${
              isPageMode && !effectiveFullscreen
                ? 'top-2.5 sm:top-4 px-3 py-1 sm:px-4 sm:py-2 text-[11px] sm:text-sm'
                : 'top-16 sm:top-20 px-4 py-2 text-xs sm:text-sm'
            }`}
          >
            <span className="text-white/75">
              {copy.resumedFrom}{' '}
              <strong className="font-mono-tabular text-white">
                {formatPlayerTime(resumedBanner)}
              </strong>
            </span>
            <button
              type="button"
              onClick={() => {
                seekToTime(0);
                contentService.clearWatchProgress(video.id);
                onProgressUpdated();
                setResumedBanner(null);
              }}
              className="text-[#F2D98D] hover:text-white font-semibold transition-colors"
            >
              {copy.startOver}
            </button>
          </div>
        )}

        {/* Main Video Surface */}
        {!showUnifiedPlayer ? (
          <div
            className={`relative w-full h-full flex flex-col items-center justify-center ${
              isPageMode && !effectiveFullscreen ? 'pt-3 pb-3' : 'pt-16 pb-4'
            } px-2 sm:px-8 gap-3`}
          >
            {embedSrc ? (
              <div className="relative w-full max-w-6xl flex-1 max-h-[78vh] flex items-center justify-center">
                <iframe
                  ref={iframeRef}
                  src={embedSrc}
                  title={title}
                  onLoad={() => {
                    try {
                      iframeRef.current?.contentWindow?.postMessage(
                        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
                        '*'
                      );
                    } catch {
                      // Ignore cross-origin restrictions
                    }
                  }}
                  className="w-full h-full aspect-video rounded border border-white/10 bg-[#080808]"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                  allowFullScreen
                />

                {activeSubtitleText && (
                  <div className="pointer-events-none absolute inset-x-3 sm:inset-x-6 bottom-6 sm:bottom-10 [@media(max-height:500px)]:bottom-4 z-20 flex justify-center">
                    <div
                      className={`font-subtitle max-w-[92vw] sm:max-w-[82vw] lg:max-w-4xl text-center px-3 sm:px-4 py-1 sm:py-1.5 rounded font-semibold whitespace-pre-line shadow-lg ${FONT_SIZE_CLASSES[subStyle.fontSize]}`}
                      style={subtitleBoxStyle}
                    >
                      {activeSubtitleText}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="text-center text-sm text-[#B3B3B3] p-8">
                Invalid or unsupported embed URL.
              </div>
            )}

            {video.subtitles.length > 0 && (
              <div className="w-full max-w-6xl bg-[#111E19] border border-white/10 rounded-md px-4 py-2 flex flex-wrap items-center justify-between gap-3 z-30">
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setEmbedTimerRunning((r) => !r)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-white/8 hover:bg-white/15 rounded text-white transition-colors"
                  >
                    {embedTimerRunning ? (
                      <Pause className="w-3.5 h-3.5" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    <span>{copy.subSyncTimer}</span>
                  </button>
                  <span className="font-mono-tabular text-white/90 px-1.5">
                    {formatTimecode(Math.max(0, effectiveSubTime))}
                  </span>
                </div>

                <div className="flex items-center gap-2">{renderSubtitleControls()}</div>
              </div>
            )}
          </div>
        ) : (
          <div
            ref={stageRef}
            className="relative w-full h-full flex items-center justify-center bg-black overflow-hidden"
            onPointerDown={(e) => {
              lastPointerTypeRef.current = e.pointerType || 'mouse';
            }}
            onClick={(e) => {
              if (openMenu) {
                setOpenMenu(null);
                return;
              }
              if (lastPointerTypeRef.current === 'touch') {
                const rect = e.currentTarget.getBoundingClientRect();
                const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
                const now = Date.now();
                const side: 'left' | 'right' = relX < 0.5 ? 'left' : 'right';
                if (
                  lastTapRef.current &&
                  lastTapRef.current.side === side &&
                  now - lastTapRef.current.time < 280
                ) {
                  lastTapRef.current = null;
                  seekBy(side === 'left' ? -10 : 10, true);
                  return;
                }
                lastTapRef.current = { time: now, side };
                if (controlsVisible) {
                  setControlsVisible(false);
                } else {
                  revealControls();
                }
              } else {
                togglePlay();
              }
            }}
            onDoubleClick={() => {
              if (lastPointerTypeRef.current !== 'touch') {
                void toggleFullscreen();
              }
            }}
          >
            {isYouTube ? (
              <>
                <div
                  className="relative flex items-center justify-center overflow-hidden"
                  style={
                    ytScaleLayout && !iosNativeYtMode
                      ? {
                          width: ytScaleLayout.displayWidth,
                          height: ytScaleLayout.displayHeight,
                        }
                      : { width: '100%', height: '100%' }
                  }
                >
                  <div
                    ref={ytMountRef}
                    className={
                      ytScaleLayout && !iosNativeYtMode
                        ? 'pointer-events-none shrink-0'
                        : iosNativeYtMode
                          ? 'w-full h-full max-h-full aspect-video'
                          : 'w-full h-full max-h-full aspect-video pointer-events-none'
                    }
                    style={
                      ytScaleLayout && !iosNativeYtMode
                        ? {
                            width: ytScaleLayout.iframeWidth,
                            height: ytScaleLayout.iframeHeight,
                            transform: `scale(${ytScaleLayout.scale})`,
                            transformOrigin: 'center center',
                          }
                        : undefined
                    }
                  />
                </div>
                {!iosNativeYtMode && <div className="absolute inset-0 z-10" />}
                {iosNativeYtMode && (
                  <div className="absolute bottom-6 inset-x-4 z-30 flex flex-col items-center gap-2.5 pointer-events-none">
                    <p className="text-[11px] sm:text-xs text-white/90 bg-[#080808]/85 px-3.5 py-1.5 rounded border border-white/15 text-center backdrop-blur-sm">
                      {copy.iosNativeHint}
                    </p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        persistProgress();
                        setIosNativeYtMode(false);
                      }}
                      className="pointer-events-auto px-4 py-2 bg-[#C81E3A] hover:bg-[#A2162F] text-white text-xs font-semibold rounded shadow-xl transition-colors"
                    >
                      {copy.iosNativeBack}
                    </button>
                  </div>
                )}
              </>
            ) : (
              <video
                ref={videoRef}
                playsInline
                x-webkit-airplay="allow"
                controlsList="nodownload"
                poster={video.heroBannerUrl || video.thumbnailUrl}
                onLoadedMetadata={handleLoadedMetadata}
                onPlay={() => {
                  setIsPlaying(true);
                  setHasPlayedOnce(true);
                  setHasEnded(false);
                }}
                onPause={() => setIsPlaying(false)}
                onWaiting={() => setIsBuffering(true)}
                onPlaying={() => setIsBuffering(false)}
                onEnded={() => {
                  setIsPlaying(false);
                  setHasEnded(true);
                  persistProgress();
                }}
                onTimeUpdate={() => {
                  const el = videoRef.current;
                  if (!el) return;
                  setCurrentTime(el.currentTime);
                  if (el.buffered.length > 0) {
                    setBufferedEnd(el.buffered.end(el.buffered.length - 1));
                  }
                }}
                onError={() =>
                  setMediaError('Unable to play this video source. Please verify the video URL.')
                }
                className={`w-full h-full max-h-full ${
                  fillScreen ? 'object-cover' : 'object-contain'
                }`}
              >
                {video.subtitles.map((track) => (
                  <track
                    key={track.id}
                    data-track-id={track.id}
                    kind="subtitles"
                    srcLang={track.lang}
                    label={track.label}
                    default={track.id === activeTrackId}
                    src={
                      track.content
                        ? `/api/subtitles/${encodeURIComponent(video.id)}/${encodeURIComponent(track.id)}.vtt`
                        : track.url
                    }
                  />
                ))}
              </video>
            )}

            {/* Cinematic Netflix-Style Paused Info Overlay */}
            {!iosNativeYtMode && !mediaError && (
              <PlayerPauseOverlay
                visible={showPauseInfo}
                eyebrow={copy.youAreWatching}
                title={title}
                description={description}
                releaseDate={video.releaseDate}
                durationSeconds={duration}
                category={video.category}
                subtitleLabels={subtitleLabels}
                translatorCredit={video.translatorCredit}
                pausedLabel={copy.pausedLabel}
              />
            )}

            {/* Animated ±10s Skip Ripple Feedback */}
            {skipFeedback && (
              <div
                key={skipFeedback.id}
                aria-hidden="true"
                className={`animate-player-skip pointer-events-none absolute top-1/2 z-30 flex flex-col items-center justify-center w-20 h-20 rounded-full bg-black/55 backdrop-blur-md text-white ${
                  skipFeedback.direction === 'back' ? 'left-[18%]' : 'right-[18%]'
                }`}
              >
                {skipFeedback.direction === 'back' ? (
                  <SkipBack10Icon className="w-8 h-8" />
                ) : (
                  <SkipForward10Icon className="w-8 h-8" />
                )}
              </div>
            )}

            {/* Buffering Spinner */}
            {isBuffering && isPlaying && !mediaError && !iosNativeYtMode && (
              <div className="pointer-events-none absolute inset-0 z-25 flex items-center justify-center">
                <div className="w-12 h-12 rounded-full border-[3px] border-white/20 border-t-[#E5C158] animate-spin" />
              </div>
            )}

            {/* Subtle Center Play / Replay Control (frosted glass instead of solid white disc) */}
            {!isPlaying && !mediaError && !iosNativeYtMode && !showPauseInfo && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (hasEnded) {
                    seekToTime(0);
                    setHasEnded(false);
                  }
                  togglePlay();
                }}
                aria-label={hasEnded ? copy.replay : copy.play}
                className="absolute z-25 w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-black/55 hover:bg-black/75 border border-white/30 backdrop-blur-md text-white flex items-center justify-center shadow-2xl transition-all duration-150 hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
              >
                {isBuffering ? (
                  <div className="w-7 h-7 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : hasEnded ? (
                  <RotateCcw className="w-7 h-7 sm:w-8 sm:h-8" />
                ) : (
                  <Play className="w-7 h-7 sm:w-8 sm:h-8 fill-white ml-1" />
                )}
              </button>
            )}

            {/* Media Error Fallback */}
            {mediaError && (
              <div className="absolute inset-x-4 max-w-md mx-auto bg-[#111E19]/95 border border-white/15 rounded-lg p-6 text-center space-y-3 z-30 shadow-2xl backdrop-blur-md">
                <p className="text-sm text-white font-medium">{mediaError}</p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void exitAllFullscreen().finally(() => onBack());
                  }}
                  className="px-5 py-2 bg-[#C81E3A] hover:bg-[#A2162F] text-white text-xs font-semibold rounded transition-colors"
                >
                  {copy.backToBrowse}
                </button>
              </div>
            )}

            {/* Floating Netflix-Style "Up Next" Card */}
            {showNextPrompt && nextVideo && !iosNativeYtMode && !mediaError && (
              <PlayerNextCard
                video={nextVideo}
                uiLang={uiLang}
                onPlayNext={handleTriggerPlayNext}
                onDismiss={() => setNextPromptDismissed(true)}
                labels={{
                  upNext: copy.upNext,
                  playNext: copy.playNext,
                  cancel: copy.cancel,
                }}
              />
            )}

            {/* Official-Style Synced Subtitle Overlay (MP4, HLS & YouTube) */}
            {activeSubtitleText && !iosNativeYtMode && (
              <div
                style={{
                  transform: 'translate3d(0, 0, 0)',
                  WebkitTransform: 'translate3d(0, 0, 0)',
                }}
                className={`pointer-events-none absolute inset-x-3 sm:inset-x-8 z-30 justify-center transition-[bottom] duration-200 ${
                  !isPlaying && !hasPlayedOnce && (isRotatedFullscreen || (isPageMode && !effectiveFullscreen))
                    ? 'hidden sm:flex'
                    : 'flex'
                } ${
                  controlsVisible
                    ? isRotatedFullscreen
                      ? 'bottom-32'
                      : isPageMode && !effectiveFullscreen
                        ? 'bottom-20 sm:bottom-36'
                        : 'bottom-36 sm:bottom-44 [@media(max-height:500px)]:bottom-28'
                    : isRotatedFullscreen
                      ? 'bottom-6'
                      : isPageMode && !effectiveFullscreen
                        ? 'bottom-3 sm:bottom-8'
                        : 'bottom-7 sm:bottom-12 [@media(max-height:500px)]:bottom-5'
                }`}
              >
                <div
                  className={`font-subtitle max-w-[92%] sm:max-w-[82%] lg:max-w-4xl text-center px-3 sm:px-4 py-1 sm:py-1.5 rounded font-semibold whitespace-pre-line shadow-lg ${FONT_SIZE_CLASSES[subStyle.fontSize]}`}
                  style={subtitleBoxStyle}
                >
                  {activeSubtitleText}
                </div>
              </div>
            )}

            {/* Bottom Controls Bar — Signature Netflix Scrubber + 3-Zone Controls */}
            {!iosNativeYtMode && (
              <div
                onClick={(e) => e.stopPropagation()}
                onTouchStart={revealControls}
                style={{
                  transform: 'translate3d(0, 0, 0)',
                  WebkitTransform: 'translate3d(0, 0, 0)',
                }}
                className={`absolute bottom-0 inset-x-0 z-40 px-3 sm:px-8 pt-14 pb-[max(0.9rem,env(safe-area-inset-bottom))] sm:pb-6 bg-gradient-to-t from-black/92 via-black/55 to-transparent transition-opacity duration-250 ${
                  controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
              >
                {/* Row 1: Full-width Netflix Scrubber + Right Remaining/Elapsed Time */}
                <div className="relative z-10 mb-2 sm:mb-3">
                  <PlayerTimeline
                    currentTime={currentTime}
                    duration={duration}
                    bufferedEnd={bufferedEnd}
                    isRotatedFullscreen={isRotatedFullscreen}
                    cues={parsedCues}
                    subTimeOffset={subTimeOffset}
                    showRemainingTime={showRemainingTime}
                    onToggleTimeMode={() => setShowRemainingTime((prev) => !prev)}
                    onSeek={seekToTime}
                    showElapsedLabel={copy.showElapsedTime}
                    showRemainingLabel={copy.showRemainingTime}
                  />
                </div>

                {/* Row 2: 3-Zone Controls (Left Transport | Center Title | Right Tools) */}
                <div className="flex items-center justify-between gap-1 sm:gap-4">
                  {/* Left Controls Cluster */}
                  <div className="flex items-center gap-0 sm:gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        if (hasEnded) {
                          seekToTime(0);
                          setHasEnded(false);
                        }
                        togglePlay();
                      }}
                      aria-label={hasEnded ? copy.replay : isPlaying ? 'Pause' : 'Play'}
                      title={hasEnded ? copy.replay : isPlaying ? 'Pause (Space)' : 'Play (Space)'}
                      className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full text-white hover:scale-110 transition-transform duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                    >
                      {hasEnded ? (
                        <RotateCcw className="w-5 h-5 sm:w-7 sm:h-7" />
                      ) : isPlaying ? (
                        <Pause className="w-5 h-5 sm:w-7 sm:h-7 fill-current" />
                      ) : (
                        <Play className="w-5 h-5 sm:w-7 sm:h-7 fill-current ml-0.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => seekBy(-10)}
                      aria-label={copy.rewind10}
                      title={copy.rewind10}
                      className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full text-white/90 hover:text-white hover:scale-110 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                    >
                      <SkipBack10Icon className="w-5 h-5 sm:w-[26px] sm:h-[26px]" />
                    </button>

                    <button
                      type="button"
                      onClick={() => seekBy(10)}
                      aria-label={copy.forward10}
                      title={copy.forward10}
                      className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full text-white/90 hover:text-white hover:scale-110 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                    >
                      <SkipForward10Icon className="w-5 h-5 sm:w-[26px] sm:h-[26px]" />
                    </button>

                    {/* Volume with Netflix-style vertical hover popover slider */}
                    <div
                      className="relative flex items-center"
                      onMouseEnter={() => setVolumeHovered(true)}
                      onMouseLeave={() => setVolumeHovered(false)}
                    >
                      <button
                        type="button"
                        onClick={toggleMute}
                        aria-label={isMuted ? 'Unmute' : 'Mute'}
                        title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                        className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full text-white/90 hover:text-white hover:scale-110 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                      >
                        {isMuted || volume === 0 ? (
                          <VolumeX className="w-5 h-5 sm:w-6 sm:h-6" />
                        ) : volume < 0.5 ? (
                          <Volume1 className="w-5 h-5 sm:w-6 sm:h-6" />
                        ) : (
                          <Volume2 className="w-5 h-5 sm:w-6 sm:h-6" />
                        )}
                      </button>

                      {/* Vertical Volume Popover (desktop) */}
                      <div
                        className={`hidden sm:flex flex-col items-center justify-center absolute bottom-12 left-1/2 -translate-x-1/2 w-10 h-32 py-3 rounded-lg bg-[#111E19]/95 border border-white/12 shadow-2xl backdrop-blur-xl transition-all duration-150 z-50 ${
                          volumeHovered
                            ? 'opacity-100 translate-y-0 pointer-events-auto'
                            : 'opacity-0 translate-y-1 pointer-events-none'
                        }`}
                      >
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.05}
                          value={isMuted ? 0 : volume}
                          onChange={(e) => handleVolumeChange(Number(e.target.value))}
                          aria-label="Volume"
                          className="player-volume-vertical h-24 w-1.5 accent-[#E5C158] cursor-pointer"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Center Video Title (Classic Netflix Bottom-Center Readout) */}
                  <div className="hidden md:flex flex-1 items-center justify-center min-w-0 px-4">
                    <p className="text-sm lg:text-base font-medium text-white/92 truncate max-w-xl">
                      {title}
                    </p>
                  </div>

                  {/* Right Controls Cluster */}
                  <div className="relative z-50 flex items-center gap-0 sm:gap-1.5 shrink-0">
                    {/* Next Video Button with Hover Preview Card (desktop/tablet; floating Up Next card still appears on mobile) */}
                    {nextVideo && onPlayNext && (
                      <div
                        className="hidden sm:block relative"
                        onMouseEnter={() => setNextBtnHovered(true)}
                        onMouseLeave={() => setNextBtnHovered(false)}
                      >
                        <button
                          type="button"
                          onClick={() => handleTriggerPlayNext(nextVideo)}
                          aria-label={copy.nextVideo}
                          title={copy.nextVideo}
                          className="inline-flex items-center justify-center w-10 h-10 rounded-full text-white/80 hover:text-white hover:scale-110 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                        >
                          <SkipForward className="w-5 h-5 sm:w-6 sm:h-6" />
                        </button>

                        {nextBtnHovered && !openMenu && (
                          <div className="hidden sm:block absolute bottom-[calc(100%+4.25rem)] right-0 w-72 bg-[#111E19]/96 backdrop-blur-xl border border-white/12 rounded-lg shadow-2xl overflow-hidden z-50 pointer-events-none">
                            <div className="px-3.5 pt-2.5 pb-1.5 text-[11px] font-semibold text-white/60">
                              {copy.nextVideo}
                            </div>
                            <div className="px-3.5 pb-3 flex items-center gap-3">
                              <div className="w-24 aspect-video rounded overflow-hidden bg-black shrink-0">
                                <img
                                  src={nextVideo.thumbnailUrl}
                                  alt={uiLang === 'th' && nextVideo.titleTh ? nextVideo.titleTh : nextVideo.title}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              </div>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <p className="text-xs font-semibold text-white line-clamp-2 leading-snug">
                                  {uiLang === 'th' && nextVideo.titleTh ? nextVideo.titleTh : nextVideo.title}
                                </p>
                                {nextVideo.durationSeconds > 0 && (
                                  <p className="text-[11px] font-mono-tabular text-white/50">
                                    {formatPlayerTime(nextVideo.durationSeconds)}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Subtitles & Appearance Unified Popover */}
                    {renderSubtitleControls()}

                    {/* Playback Speed */}
                    <div className="sm:relative">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenMenu((prev) => (prev === 'speed' ? null : 'speed'))
                        }
                        aria-label={copy.speed}
                        title={copy.speed}
                        aria-expanded={openMenu === 'speed'}
                        className={`inline-flex items-center justify-center gap-1 h-9 px-1.5 sm:h-10 sm:px-2 rounded-full transition-all duration-150 hover:scale-105 ${
                          openMenu === 'speed' || playbackRate !== 1
                            ? 'text-white'
                            : 'text-white/75 hover:text-white'
                        }`}
                      >
                        <Gauge className="w-5 h-5 sm:w-[22px] sm:h-[22px] shrink-0" />
                        {playbackRate !== 1 && (
                          <span className="text-[11px] font-mono-tabular font-semibold text-[#F2D98D]">
                            {playbackRate}x
                          </span>
                        )}
                      </button>

                      {openMenu === 'speed' && (
                        <div className="absolute bottom-[calc(100%+4.25rem)] right-0 w-48 max-w-[calc(100vw-2rem)] bg-[#111E19]/96 backdrop-blur-xl border border-white/12 rounded-lg shadow-[0_24px_60px_rgba(0,0,0,0.85)] py-1.5 z-50">
                          <div className="px-4 py-2 text-xs font-semibold text-white/60 border-b border-white/10">
                            {copy.speed}
                          </div>
                          {PLAYBACK_RATES.map((rate) => {
                            const isActive = playbackRate === rate;
                            return (
                              <button
                                key={rate}
                                type="button"
                                onClick={() => handleSpeedChange(rate)}
                                className={`w-full flex items-center justify-between px-4 py-2 text-sm font-mono-tabular transition-colors ${
                                  isActive
                                    ? 'text-white font-semibold bg-white/8'
                                    : 'text-white/70 hover:text-white hover:bg-white/6'
                                }`}
                              >
                                <span>{rate === 1 ? '1.0x (Normal)' : `${rate}x`}</span>
                                {isActive && <Check className="w-4 h-4 text-[#E5C158]" />}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Video Quality / Resolution */}
                    {qualityOptions.length > 0 && (
                      <div className="sm:relative">
                        <button
                          type="button"
                          onClick={() =>
                            setOpenMenu((prev) => (prev === 'quality' ? null : 'quality'))
                          }
                          aria-label={copy.quality}
                          title={`${copy.quality}: ${qualityButtonLabel}`}
                          aria-expanded={openMenu === 'quality'}
                          className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full transition-all duration-150 hover:scale-110 ${
                            openMenu === 'quality'
                              ? 'text-white'
                              : 'text-white/75 hover:text-white'
                          }`}
                        >
                          <Settings className="w-5 h-5 sm:w-[22px] sm:h-[22px]" />
                        </button>

                        {openMenu === 'quality' && (
                          <div className="absolute bottom-[calc(100%+4.25rem)] right-0 w-56 max-w-[calc(100vw-2rem)] max-h-[60vh] overflow-y-auto bg-[#111E19]/96 backdrop-blur-xl border border-white/12 rounded-lg shadow-[0_24px_60px_rgba(0,0,0,0.85)] py-1.5 z-50">
                            <div className="px-4 py-2 text-xs font-semibold text-white/60 border-b border-white/10 flex items-center justify-between gap-2">
                              <span>{copy.quality}</span>
                              {actualQualityLabel && (
                                <span className="font-mono-tabular text-[11px] text-white/80">
                                  {actualQualityLabel}
                                </span>
                              )}
                            </div>
                            {qualityOptions.map((opt) => {
                              const isSelected = activeQualityId === opt.id;
                              const displayLabel =
                                opt.id === 'auto' && actualQualityLabel
                                  ? `${opt.label} (${actualQualityLabel})`
                                  : opt.label;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => handleQualityChange(opt)}
                                  className={`w-full flex items-center justify-between gap-2 px-4 py-2 text-sm transition-colors ${
                                    isSelected
                                      ? 'text-white font-semibold bg-white/8'
                                      : 'text-white/70 hover:text-white hover:bg-white/6'
                                  }`}
                                >
                                  <span className="truncate">{displayLabel}</span>
                                  {isSelected && (
                                    <Check className="w-4 h-4 text-[#E5C158] shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Optional Manual Screen Rotate (only in portrait fullscreen) */}
                    {effectiveFullscreen &&
                      (isRotatedFullscreen || viewportSize.height > viewportSize.width) && (
                        <button
                          type="button"
                          onClick={() => void toggleRotateFullscreen()}
                          aria-label={isRotatedFullscreen ? copy.resetRotation : copy.rotateScreen}
                          title={isRotatedFullscreen ? copy.resetRotation : copy.rotateScreen}
                          className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full transition-all duration-150 hover:scale-110 ${
                            isRotatedFullscreen
                              ? 'text-[#F2D98D]'
                              : 'text-white/75 hover:text-white'
                          }`}
                        >
                          <RotateCw className="w-5 h-5" />
                        </button>
                      )}

                    {/* Edge-to-Edge Fill / Fit Toggle (Fullscreen) */}
                    {effectiveFullscreen && (
                      <button
                        type="button"
                        onClick={() => setFillScreen((f) => !f)}
                        aria-label={fillScreen ? copy.fitScreen : copy.fillScreen}
                        title={fillScreen ? copy.fitScreen : copy.fillScreen}
                        className={`inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full transition-all duration-150 hover:scale-110 ${
                          fillScreen ? 'text-[#F2D98D]' : 'text-white/75 hover:text-white'
                        }`}
                      >
                        <Scan className="w-5 h-5" />
                      </button>
                    )}

                    {/* Picture-in-Picture (MP4/HLS, tablet/desktop) */}
                    {pipSupported && (
                      <button
                        type="button"
                        onClick={togglePip}
                        aria-label="Picture in Picture"
                        title="Picture in Picture"
                        className="hidden sm:inline-flex items-center justify-center w-10 h-10 rounded-full text-white/75 hover:text-white hover:scale-110 transition-all duration-150"
                      >
                        <PictureInPicture2 className="w-5 h-5" />
                      </button>
                    )}

                    {/* Fullscreen */}
                    <button
                      type="button"
                      onClick={toggleFullscreen}
                      aria-label={effectiveFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                      title={effectiveFullscreen ? 'Exit Fullscreen (F)' : 'Enter Fullscreen (F)'}
                      className="inline-flex items-center justify-center w-9 h-9 sm:w-11 sm:h-11 rounded-full text-white/90 hover:text-white hover:scale-110 transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E5C158]"
                    >
                      {effectiveFullscreen ? (
                        <Minimize className="w-5 h-5 sm:w-6 sm:h-6" />
                      ) : (
                        <Maximize className="w-5 h-5 sm:w-6 sm:h-6" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
