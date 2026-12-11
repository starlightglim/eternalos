import { useState, useRef, useEffect, useCallback } from 'react';
import { useDesktopStore } from '../../stores/desktopStore';
import { getFileUrl, isApiConfigured } from '../../services/api';
import { useFileTokenVersion } from '../../hooks/useFileToken';
import styles from './VideoPlayer.module.css';

interface VideoPlayerProps {
  itemId: string;
  r2Key?: string;
  name?: string;
}

const PLAYBACK_SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];

function formatTime(seconds: number): string {
  if (isNaN(seconds) || !isFinite(seconds) || seconds < 0) return '0:00';
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  const secs = Math.floor(seconds % 60);
  if (hrs > 0) {
    return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatQualityBadge(w: number, h: number): string {
  const shortSide = Math.min(w, h);
  if (shortSide >= 2160) return '4K';
  if (shortSide >= 1440) return '1440p';
  if (shortSide >= 1080) return '1080p';
  if (shortSide >= 720) return '720p';
  if (shortSide >= 480) return '480p';
  return `${w}×${h}`;
}

/**
 * VideoPlayer - Upgraded EternalOS video viewer
 * Features:
 * - Pointer-captured drag scrubbing with buffered range & hover time tooltip
 * - Center play button when paused + brief action HUD feedback
 * - Skip -10s / +10s, frame step (,/.) when paused, loop toggle, Fit/Fill toggle
 * - Picture-in-Picture, container fullscreen with auto-hiding controls
 * - Rich keyboard shortcuts (Space/K, J/L, Arrows, 0-9, M, R, F, ,/.)
 */
export function VideoPlayer({ itemId, r2Key: propR2Key, name: propName }: VideoPlayerProps) {
  const item = useDesktopStore((state) => state.getItem(itemId));
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const scrubberRef = useRef<HTMLDivElement>(null);
  const speedControlRef = useRef<HTMLDivElement>(null);
  const moreControlRef = useRef<HTMLDivElement>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPercent, setBufferedPercent] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isBuffering, setIsBuffering] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [showRemaining, setShowRemaining] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [showSpeedMenu, setShowSpeedMenu] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [isHoveringControls, setIsHoveringControls] = useState(false);
  const [hoverPercent, setHoverPercent] = useState<number | null>(null);
  const [hudText, setHudText] = useState<string | null>(null);
  const [videoDims, setVideoDims] = useState<{ w: number; h: number } | null>(null);

  const hudTimerRef = useRef<number | null>(null);
  const hideControlsTimerRef = useRef<number | null>(null);
  const scrubbingRef = useRef(false);
  const wasPlayingBeforeScrubRef = useRef(false);

  const r2Key = propR2Key || item?.r2Key;
  const fileName = propName || item?.name || 'Video';

  useFileTokenVersion();
  const videoUrl = r2Key && isApiConfigured ? getFileUrl(r2Key) : null;

  const supportsPiP =
    typeof document !== 'undefined' &&
    'pictureInPictureEnabled' in document &&
    Boolean((document as Document & { pictureInPictureEnabled?: boolean }).pictureInPictureEnabled);

  const flashHud = useCallback((text: string) => {
    setHudText(text);
    if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
    hudTimerRef.current = window.setTimeout(() => {
      setHudText(null);
    }, 850);
  }, []);

  useEffect(() => {
    return () => {
      if (hudTimerRef.current) window.clearTimeout(hudTimerRef.current);
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    };
  }, []);

  const scheduleHideControls = useCallback((delayMs = 2200) => {
    if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
    setControlsVisible(true);
    if (isPlaying && !isScrubbing && !showSpeedMenu && !showMoreMenu && !isHoveringControls) {
      hideControlsTimerRef.current = window.setTimeout(() => {
        setControlsVisible(false);
      }, delayMs);
    }
  }, [isPlaying, isScrubbing, showSpeedMenu, showMoreMenu, isHoveringControls]);

  useEffect(() => {
    if (!isPlaying || isScrubbing || showSpeedMenu || showMoreMenu || isHoveringControls) {
      if (hideControlsTimerRef.current) window.clearTimeout(hideControlsTimerRef.current);
      const raf = window.requestAnimationFrame(() => setControlsVisible(true));
      return () => window.cancelAnimationFrame(raf);
    }
    const raf = window.requestAnimationFrame(() => scheduleHideControls());
    return () => window.cancelAnimationFrame(raf);
  }, [isPlaying, isScrubbing, showSpeedMenu, showMoreMenu, isHoveringControls, scheduleHideControls]);

  // Close speed / overflow menus when clicking outside
  useEffect(() => {
    if (!showSpeedMenu && !showMoreMenu) return;
    const onDown = (e: PointerEvent) => {
      if (showSpeedMenu && speedControlRef.current && !speedControlRef.current.contains(e.target as Node)) {
        setShowSpeedMenu(false);
      }
      if (showMoreMenu && moreControlRef.current && !moreControlRef.current.contains(e.target as Node)) {
        setShowMoreMenu(false);
      }
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [showSpeedMenu, showMoreMenu]);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused || video.ended) {
      video.play().catch((err) => {
        console.error('Failed to play video:', err);
        setError('Failed to play video');
      });
    } else {
      video.pause();
    }
  }, []);

  const seekToRatio = useCallback(
    (ratio: number) => {
      const video = videoRef.current;
      if (!video || !duration) return;
      const clamped = Math.max(0, Math.min(1, ratio));
      const nextTime = clamped * duration;
      video.currentTime = nextTime;
      setCurrentTime(nextTime);
    },
    [duration]
  );

  const seekBy = useCallback(
    (seconds: number, label?: string) => {
      const video = videoRef.current;
      if (!video || !duration) return;
      const nextTime = Math.max(0, Math.min(duration, video.currentTime + seconds));
      video.currentTime = nextTime;
      setCurrentTime(nextTime);
      if (label) flashHud(label);
    },
    [duration, flashHud]
  );

  const handleScrubPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!duration || !scrubberRef.current) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      scrubbingRef.current = true;
      setIsScrubbing(true);
      const video = videoRef.current;
      if (video && !video.paused) {
        wasPlayingBeforeScrubRef.current = true;
        video.pause();
      } else {
        wasPlayingBeforeScrubRef.current = false;
      }
      const rect = scrubberRef.current.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / Math.max(1, rect.width);
      seekToRatio(ratio);
      setHoverPercent(Math.max(0, Math.min(100, ratio * 100)));
    },
    [duration, seekToRatio]
  );

  const handleScrubPointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!scrubberRef.current) return;
      const rect = scrubberRef.current.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
      setHoverPercent(ratio * 100);
      if (scrubbingRef.current) {
        seekToRatio(ratio);
      }
    },
    [seekToRatio]
  );

  const finishScrub = useCallback(() => {
    if (!scrubbingRef.current) return;
    scrubbingRef.current = false;
    setIsScrubbing(false);
    if (wasPlayingBeforeScrubRef.current && videoRef.current) {
      videoRef.current.play().catch(() => {});
    }
    wasPlayingBeforeScrubRef.current = false;
  }, []);

  const toggleFullscreen = useCallback(() => {
    const target = containerRef.current || videoRef.current;
    if (!target) return;
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    } else {
      target.requestFullscreen().catch((err) => {
        console.error('Failed to enter fullscreen:', err);
      });
    }
  }, []);

  const togglePiP = useCallback(async () => {
    const video = videoRef.current;
    if (!video || !supportsPiP) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else {
        await video.requestPictureInPicture();
      }
    } catch (err) {
      console.error('PiP failed:', err);
    }
  }, [supportsPiP]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const nextMuted = !isMuted;
    video.muted = nextMuted;
    setIsMuted(nextMuted);
    flashHud(nextMuted ? 'Muted' : `Volume ${Math.round(volume * 100)}%`);
  }, [isMuted, volume, flashHud]);

  const handleVolumeChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const video = videoRef.current;
      if (!video) return;
      const newVol = parseFloat(e.target.value);
      video.volume = newVol;
      setVolume(newVol);
      if (newVol > 0 && isMuted) {
        video.muted = false;
        setIsMuted(false);
      } else if (newVol === 0 && !isMuted) {
        video.muted = true;
        setIsMuted(true);
      }
    },
    [isMuted]
  );

  const toggleLoop = useCallback(() => {
    const video = videoRef.current;
    const next = !isLooping;
    if (video) video.loop = next;
    setIsLooping(next);
    flashHud(next ? 'Loop On' : 'Loop Off');
  }, [isLooping, flashHud]);

  const handleSpeedChange = useCallback(
    (speed: number) => {
      if (!videoRef.current) return;
      videoRef.current.playbackRate = speed;
      setPlaybackSpeed(speed);
      setShowSpeedMenu(false);
      flashHud(`${speed}×`);
    },
    [flashHud]
  );

  const handleRetry = useCallback(() => {
    setError(null);
    setIsLoading(true);
    setIsBuffering(false);
    setRetryCount((c) => c + 1);
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (!container.contains(document.activeElement) && document.activeElement !== document.body) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key >= '0' && key <= '9' && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        const pct = parseInt(key, 10) / 10;
        seekToRatio(pct);
        flashHud(`${Math.round(pct * 100)}%`);
        return;
      }

      switch (e.key) {
        case ' ':
        case 'k':
        case 'K':
          e.preventDefault();
          togglePlay();
          break;
        case 'ArrowLeft':
          e.preventDefault();
          seekBy(-5, '-5s');
          break;
        case 'ArrowRight':
          e.preventDefault();
          seekBy(5, '+5s');
          break;
        case 'j':
        case 'J':
          e.preventDefault();
          seekBy(-10, '-10s');
          break;
        case 'l':
        case 'L':
          e.preventDefault();
          seekBy(10, '+10s');
          break;
        case ',':
          if (videoRef.current?.paused) {
            e.preventDefault();
            seekBy(-1 / 30, '-1 frame');
          }
          break;
        case '.':
          if (videoRef.current?.paused) {
            e.preventDefault();
            seekBy(1 / 30, '+1 frame');
          }
          break;
        case 'ArrowUp':
          e.preventDefault();
          if (videoRef.current) {
            const nextVol = Math.min(1, Math.round((volume + 0.1) * 10) / 10);
            videoRef.current.volume = nextVol;
            videoRef.current.muted = false;
            setVolume(nextVol);
            setIsMuted(false);
            flashHud(`Volume ${Math.round(nextVol * 100)}%`);
          }
          break;
        case 'ArrowDown':
          e.preventDefault();
          if (videoRef.current) {
            const nextVol = Math.max(0, Math.round((volume - 0.1) * 10) / 10);
            videoRef.current.volume = nextVol;
            setVolume(nextVol);
            setIsMuted(nextVol === 0);
            flashHud(nextVol === 0 ? 'Muted' : `Volume ${Math.round(nextVol * 100)}%`);
          }
          break;
        case 'm':
        case 'M':
          e.preventDefault();
          toggleMute();
          break;
        case 'r':
        case 'R':
          e.preventDefault();
          toggleLoop();
          break;
        case 'f':
        case 'F':
          e.preventDefault();
          toggleFullscreen();
          break;
        case 'Escape':
          setShowSpeedMenu(false);
          setShowMoreMenu(false);
          break;
      }
    };

    container.tabIndex = 0;
    container.addEventListener('keydown', handleKeyDown);
    return () => container.removeEventListener('keydown', handleKeyDown);
  }, [togglePlay, seekBy, seekToRatio, volume, toggleMute, toggleLoop, toggleFullscreen, flashHud]);

  // Video element events — re-bind whenever videoUrl changes or Retry remounts <video>
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const updateBuffered = () => {
      if (!video.duration || video.buffered.length === 0) {
        setBufferedPercent(0);
        return;
      }
      const end = video.buffered.end(video.buffered.length - 1);
      setBufferedPercent(Math.min(100, (end / video.duration) * 100));
    };

    const handlePlay = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };
    const handlePause = () => setIsPlaying(false);
    const handleTimeUpdate = () => {
      if (!scrubbingRef.current) setCurrentTime(video.currentTime);
    };
    const handleDurationChange = () => setDuration(video.duration || 0);
    const handleLoadedMetadata = () => {
      setDuration(video.duration || 0);
      if (video.videoWidth && video.videoHeight) {
        setVideoDims({ w: video.videoWidth, h: video.videoHeight });
      }
      updateBuffered();
    };
    const handleLoadedData = () => {
      setIsLoading(false);
      setIsBuffering(false);
      updateBuffered();
    };
    const handleWaiting = () => setIsBuffering(true);
    const handlePlaying = () => {
      setIsLoading(false);
      setIsBuffering(false);
    };
    const handleError = () => {
      setError('Failed to load video file');
      setIsLoading(false);
      setIsBuffering(false);
    };
    const handleEnded = () => {
      if (!video.loop) {
        setIsPlaying(false);
      }
    };
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };

    video.addEventListener('play', handlePlay);
    video.addEventListener('pause', handlePause);
    video.addEventListener('timeupdate', handleTimeUpdate);
    video.addEventListener('durationchange', handleDurationChange);
    video.addEventListener('loadedmetadata', handleLoadedMetadata);
    video.addEventListener('loadeddata', handleLoadedData);
    video.addEventListener('canplay', handleLoadedData);
    video.addEventListener('progress', updateBuffered);
    video.addEventListener('waiting', handleWaiting);
    video.addEventListener('playing', handlePlaying);
    video.addEventListener('error', handleError);
    video.addEventListener('ended', handleEnded);
    document.addEventListener('fullscreenchange', handleFullscreenChange);

    // If the video already loaded metadata/frames from cache before listeners bound, sync immediately.
    if (video.readyState >= 1) {
      handleLoadedMetadata();
    }
    if (video.readyState >= 2) {
      handleLoadedData();
    }

    return () => {
      video.removeEventListener('play', handlePlay);
      video.removeEventListener('pause', handlePause);
      video.removeEventListener('timeupdate', handleTimeUpdate);
      video.removeEventListener('durationchange', handleDurationChange);
      video.removeEventListener('loadedmetadata', handleLoadedMetadata);
      video.removeEventListener('loadeddata', handleLoadedData);
      video.removeEventListener('canplay', handleLoadedData);
      video.removeEventListener('progress', updateBuffered);
      video.removeEventListener('waiting', handleWaiting);
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('error', handleError);
      video.removeEventListener('ended', handleEnded);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [videoUrl, error, retryCount]);

  if (!r2Key && !item) {
    return (
      <div className={styles.container}>
        <div className={styles.errorState}>
          <div className={styles.errorIcon}>!</div>
          <p>Video file not found</p>
        </div>
      </div>
    );
  }

  if (!videoUrl) {
    return (
      <div className={styles.container}>
        <div className={styles.demoMode}>
          <div className={styles.demoIcon}>
            <svg width="64" height="64" viewBox="0 0 64 64" fill="none">
              <rect x="8" y="12" width="48" height="36" fill="#2a2a2a" stroke="#000" strokeWidth="2" />
              <rect x="12" y="16" width="40" height="28" fill="#1a1a1a" />
              <polygon points="28,24 28,40 40,32" fill="#808080" />
              <rect x="6" y="48" width="12" height="8" fill="#808080" stroke="#000" strokeWidth="1" />
              <rect x="46" y="48" width="12" height="8" fill="#808080" stroke="#000" strokeWidth="1" />
            </svg>
          </div>
          <p className={styles.demoText}>{fileName}</p>
          <p className={styles.demoSubtext}>Demo mode: No video data</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={styles.container}>
        <div className={styles.errorState}>
          <div className={styles.errorIcon}>!</div>
          <p>{error}</p>
          <button type="button" className={styles.retryButton} onClick={handleRetry}>
            Retry
          </button>
        </div>
      </div>
    );
  }

  const progressPercent = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const hoverTime = hoverPercent !== null && duration > 0 ? (hoverPercent / 100) * duration : null;
  const remaining = Math.max(0, duration - currentTime);
  const effectiveVolume = isMuted ? 0 : volume;
  const showChrome = controlsVisible || !isPlaying || isScrubbing || showSpeedMenu || showMoreMenu;

  return (
    <div
      className={`${styles.container} ${isFullscreen ? styles.fullscreen : ''} ${!showChrome && isFullscreen ? styles.hideCursor : ''}`}
      ref={containerRef}
      data-theme-immune="true"
      onPointerMove={() => scheduleHideControls(2200)}
      onPointerLeave={() => {
        if (isPlaying && !isScrubbing && !showSpeedMenu && !showMoreMenu) {
          scheduleHideControls(350);
        }
      }}
    >
      {/* Full-bleed video stage */}
      <div className={styles.videoWrapper} onDoubleClick={toggleFullscreen}>
        <video
          ref={videoRef}
          src={videoUrl}
          crossOrigin="anonymous"
          preload="metadata"
          playsInline
          loop={isLooping}
          className={`${styles.video} ${fitMode === 'cover' ? styles.videoCover : ''}`}
          onClick={togglePlay}
        />

        {/* Floating top info bar (fades with controls) */}
        <div className={`${styles.topBar} ${!showChrome ? styles.topBarHidden : ''}`}>
          <span className={styles.topTitle} title={fileName}>{fileName}</span>
          {videoDims && (
            <span className={styles.metaPill} title={`${videoDims.w}×${videoDims.h}`}>
              {formatQualityBadge(videoDims.w, videoDims.h)}
            </span>
          )}
        </div>

        {/* Center play button when paused & ready */}
        {!isPlaying && !isLoading && !isBuffering && (
          <button
            type="button"
            className={styles.centerPlayButton}
            onClick={togglePlay}
            aria-label="Play video"
          >
            <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <polygon points="8,5 20,12 8,19" />
            </svg>
          </button>
        )}

        {/* Brief HUD feedback pill */}
        {hudText && (
          <div className={styles.hudPill} role="status" aria-live="polite">
            {hudText}
          </div>
        )}

        {/* Loading / buffering spinner */}
        {(isLoading || isBuffering) && (
          <div className={styles.loadingOverlay}>
            <div className={styles.loadingSpinner} />
            <span>{isLoading ? 'Loading video...' : 'Buffering...'}</span>
          </div>
        )}
      </div>

      {/* Floating dark-glass cinema controls overlay */}
      <div
        className={`${styles.controlsDock} ${!showChrome ? styles.controlsHidden : ''}`}
        data-no-drag="true"
        onPointerEnter={() => setIsHoveringControls(true)}
        onPointerLeave={() => setIsHoveringControls(false)}
      >
        {/* Interactive Scrubber */}
        <div
          ref={scrubberRef}
          className={`${styles.scrubber} ${isScrubbing ? styles.scrubberActive : ''}`}
          onPointerDown={handleScrubPointerDown}
          onPointerMove={handleScrubPointerMove}
          onPointerUp={finishScrub}
          onPointerCancel={finishScrub}
          onPointerLeave={() => {
            if (!scrubbingRef.current) setHoverPercent(null);
          }}
          role="slider"
          aria-label="Seek video"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(currentTime)}
        >
          {hoverTime !== null && hoverPercent !== null && (
            <div
              className={styles.hoverTooltip}
              style={{ left: `${Math.max(4, Math.min(96, hoverPercent))}%` }}
            >
              {formatTime(hoverTime)}
            </div>
          )}
          <div className={styles.progressTrack}>
            <div className={styles.bufferedFill} style={{ width: `${bufferedPercent}%` }} />
            <div className={styles.progressFill} style={{ width: `${progressPercent}%` }} />
          </div>
          <div className={styles.scrubberThumb} style={{ left: `${progressPercent}%` }} />
        </div>

        {/* Transport & utility buttons */}
        <div className={styles.controlsRow}>
          <div className={styles.controlsGroup}>
            <button
              type="button"
              className={`${styles.controlButton} ${styles.playButton}`}
              onClick={togglePlay}
              disabled={isLoading}
              title={isPlaying ? 'Pause (Space)' : 'Play (Space)'}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? (
                <svg viewBox="0 0 16 16" fill="currentColor">
                  <rect x="3" y="2" width="3.5" height="12" rx="0.8" />
                  <rect x="9.5" y="2" width="3.5" height="12" rx="0.8" />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" fill="currentColor">
                  <polygon points="3.5,2 13.5,8 3.5,14" />
                </svg>
              )}
            </button>

            <button
              type="button"
              className={`${styles.controlButton} ${styles.skipButton}`}
              onClick={() => seekBy(-10, '-10s')}
              disabled={isLoading || !duration}
              title="Back 10s (J)"
              aria-label="Seek back 10 seconds"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5.5 4.5L2.5 7l3 2.5" />
                <path d="M3 7h6.5a3.5 3.5 0 1 1 0 7H7" />
              </svg>
            </button>

            <button
              type="button"
              className={`${styles.controlButton} ${styles.skipButton}`}
              onClick={() => seekBy(10, '+10s')}
              disabled={isLoading || !duration}
              title="Forward 10s (L)"
              aria-label="Seek forward 10 seconds"
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M10.5 4.5L13.5 7l-3 2.5" />
                <path d="M13 7H6.5a3.5 3.5 0 1 0 0 7H9" />
              </svg>
            </button>

            <div className={styles.volumeGroup}>
              <button
                type="button"
                className={styles.controlButton}
                onClick={toggleMute}
                title={isMuted ? 'Unmute (M)' : 'Mute (M)'}
                aria-label={isMuted ? 'Unmute' : 'Mute'}
              >
                {isMuted || volume === 0 ? (
                  <svg viewBox="0 0 16 16" fill="currentColor">
                    <path d="M2 5.5h2.5l3.5-3v11l-3.5-3H2v-5z" />
                    <path d="M11 5.5l3.5 5M14.5 5.5l-3.5 5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                ) : volume < 0.5 ? (
                  <svg viewBox="0 0 16 16" fill="currentColor">
                    <path d="M2 5.5h2.5l3.5-3v11l-3.5-3H2v-5z" />
                    <path d="M10.5 5.5c1 1 1 4 0 5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 16 16" fill="currentColor">
                    <path d="M2 5.5h2.5l3.5-3v11l-3.5-3H2v-5z" />
                    <path d="M10.5 5.5c1 1 1 4 0 5M12.5 3.5c2 2 2 7 0 9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                )}
              </button>
              <div className={styles.volumePopover}>
                <span className={styles.volumePct}>{Math.round(effectiveVolume * 100)}%</span>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={effectiveVolume}
                  onChange={handleVolumeChange}
                  className={styles.volumeSlider}
                  style={{ '--vol-pct': `${Math.round(effectiveVolume * 100)}%` } as React.CSSProperties}
                  title={`Volume: ${Math.round(effectiveVolume * 100)}%`}
                  aria-label="Volume"
                />
              </div>
            </div>

            <button
              type="button"
              className={styles.timeButton}
              onClick={() => setShowRemaining((v) => !v)}
              title="Click to toggle remaining time"
            >
              <span>{showRemaining ? `-${formatTime(remaining)}` : formatTime(currentTime)}</span>
              <span className={styles.timeTotal}>
                <span className={styles.timeSeparator}>/</span>
                <span>{formatTime(duration)}</span>
              </span>
            </button>
          </div>

          <div className={styles.controlsGroup}>
            <button
              type="button"
              className={`${styles.controlButton} ${styles.secondaryControl} ${isLooping ? styles.controlButtonActive : ''}`}
              onClick={toggleLoop}
              title={isLooping ? 'Loop On (R)' : 'Loop Off (R)'}
              aria-label="Toggle loop"
              aria-pressed={isLooping}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 3l2 2-2 2" />
                <path d="M2.5 8V6.5A1.5 1.5 0 0 1 4 5h10" />
                <path d="M4 13l-2-2 2-2" />
                <path d="M13.5 8v1.5A1.5 1.5 0 0 1 12 11H2" />
              </svg>
            </button>

            <div className={`${styles.speedControl} ${styles.secondaryControl}`} ref={speedControlRef}>
              <button
                type="button"
                className={`${styles.controlButton} ${styles.speedButton} ${playbackSpeed !== 1 ? styles.controlButtonActive : ''}`}
                onClick={() => setShowSpeedMenu((s) => !s)}
                title="Playback Speed"
                aria-label="Playback speed"
                aria-expanded={showSpeedMenu}
              >
                <span className={styles.speedLabel}>{playbackSpeed}×</span>
              </button>
              {showSpeedMenu && (
                <div className={styles.speedMenu} role="menu">
                  {PLAYBACK_SPEEDS.map((speed) => (
                    <button
                      type="button"
                      key={speed}
                      role="menuitemradio"
                      aria-checked={playbackSpeed === speed}
                      className={`${styles.speedOption} ${playbackSpeed === speed ? styles.speedOptionActive : ''}`}
                      onClick={() => handleSpeedChange(speed)}
                    >
                      {speed}×
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              className={`${styles.controlButton} ${styles.secondaryControl} ${fitMode === 'cover' ? styles.controlButtonActive : ''}`}
              onClick={() => {
                const next = fitMode === 'contain' ? 'cover' : 'contain';
                setFitMode(next);
                flashHud(next === 'cover' ? 'Fill Frame' : 'Fit Frame');
              }}
              title={fitMode === 'contain' ? 'Fill frame' : 'Fit frame'}
              aria-label={fitMode === 'contain' ? 'Fill frame' : 'Fit frame'}
            >
              <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <rect x="2" y="3.5" width="12" height="9" rx="1" />
                {fitMode === 'contain' ? (
                  <path d="M5 6.5h6v3H5z" fill="currentColor" stroke="none" />
                ) : (
                  <path d="M3.5 5h9v6h-9z" fill="currentColor" stroke="none" />
                )}
              </svg>
            </button>

            {supportsPiP && (
              <button
                type="button"
                className={`${styles.controlButton} ${styles.secondaryControl}`}
                onClick={togglePiP}
                title="Picture-in-Picture"
                aria-label="Picture in Picture"
              >
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="1.5" y="2.5" width="13" height="11" rx="1.2" />
                  <rect x="8" y="7.5" width="5" height="4.2" rx="0.6" fill="currentColor" />
                </svg>
              </button>
            )}

            {/* Overflow menu shown on narrow windows (< 350px) */}
            <div className={styles.moreControl} ref={moreControlRef}>
              <button
                type="button"
                className={`${styles.controlButton} ${showMoreMenu || isLooping || playbackSpeed !== 1 || fitMode === 'cover' ? styles.controlButtonActive : ''}`}
                onClick={() => setShowMoreMenu((m) => !m)}
                title="More controls"
                aria-label="More controls"
                aria-expanded={showMoreMenu}
              >
                <svg viewBox="0 0 16 16" fill="currentColor">
                  <circle cx="3.5" cy="8" r="1.4" />
                  <circle cx="8" cy="8" r="1.4" />
                  <circle cx="12.5" cy="8" r="1.4" />
                </svg>
              </button>
              {showMoreMenu && (
                <div className={styles.moreMenu} role="menu">
                  <button
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={isLooping}
                    className={`${styles.moreOption} ${isLooping ? styles.moreOptionActive : ''}`}
                    onClick={() => {
                      toggleLoop();
                      setShowMoreMenu(false);
                    }}
                  >
                    <span>Loop</span>
                    <span className={styles.moreValue}>{isLooping ? 'On' : 'Off'}</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={`${styles.moreOption} ${playbackSpeed !== 1 ? styles.moreOptionActive : ''}`}
                    onClick={() => {
                      const idx = PLAYBACK_SPEEDS.indexOf(playbackSpeed);
                      const next = PLAYBACK_SPEEDS[(idx + 1) % PLAYBACK_SPEEDS.length];
                      handleSpeedChange(next);
                    }}
                  >
                    <span>Speed</span>
                    <span className={styles.moreValue}>{playbackSpeed}×</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    className={`${styles.moreOption} ${fitMode === 'cover' ? styles.moreOptionActive : ''}`}
                    onClick={() => {
                      const next = fitMode === 'contain' ? 'cover' : 'contain';
                      setFitMode(next);
                      flashHud(next === 'cover' ? 'Fill Frame' : 'Fit Frame');
                      setShowMoreMenu(false);
                    }}
                  >
                    <span>Frame</span>
                    <span className={styles.moreValue}>{fitMode === 'cover' ? 'Fill' : 'Fit'}</span>
                  </button>
                  {supportsPiP && (
                    <button
                      type="button"
                      role="menuitem"
                      className={styles.moreOption}
                      onClick={() => {
                        void togglePiP();
                        setShowMoreMenu(false);
                      }}
                    >
                      <span>Picture-in-Picture</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            <button
              type="button"
              className={styles.controlButton}
              onClick={toggleFullscreen}
              title={isFullscreen ? 'Exit Fullscreen (F)' : 'Fullscreen (F)'}
              aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            >
              {isFullscreen ? (
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M6 2.5v3.5H2.5M10 2.5v3.5h3.5M6 13.5V10H2.5M10 13.5V10h3.5" />
                </svg>
              ) : (
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
                  <path d="M2.5 6V2.5H6M13.5 6V2.5H10M2.5 10v3.5H6M13.5 10v3.5H10" />
                </svg>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
