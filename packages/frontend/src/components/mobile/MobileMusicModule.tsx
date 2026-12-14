/**
 * MobileMusicModule — Live inline mini audio player block for the mobile modular board.
 *
 * Plays tracks directly on the page without opening a modal/window. Adapts its visual
 * skin to match the active block frame style (Retro 98 Webamp LCD, Scrapbook cassette,
 * Glass, or Minimal).
 */

import { useEffect, useRef, useState } from 'react';
import type { MobileBlockStyle } from '../../types';
import type { PlayableMobileTrack } from './mobileLayout';
import styles from './MobileMusicModule.module.css';

interface MobileMusicModuleProps {
  tracks: PlayableMobileTrack[];
  title?: string;
  frameStyle: MobileBlockStyle;
  compact?: boolean;
  singleRow?: boolean;
  disabled?: boolean;
  bgColor?: string;
  textColor?: string;
  accentColor?: string;
}

function fmtTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function MobileMusicModule({
  tracks,
  title,
  frameStyle,
  compact = false,
  singleRow = false,
  disabled = false,
  bgColor,
  textColor,
  accentColor,
}: MobileMusicModuleProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const safeIdx = tracks.length > 0 ? index % tracks.length : 0;
  const current = tracks[safeIdx];
  const isPlaying = playing && Boolean(current);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!current) {
      audio.pause();
      return;
    }
    if (audio.src !== current.src) {
      audio.src = current.src;
      if (playing) {
        audio.play().catch(() => setPlaying(false));
      }
    }
  }, [current, playing]);

  const togglePlay = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled || !current || !audioRef.current) return;
    if (isPlaying) {
      audioRef.current.pause();
      setPlaying(false);
    } else {
      audioRef.current.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }
  };

  const stepTrack = (delta: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (disabled || tracks.length <= 1) return;
    setCurrentTime(0);
    setDuration(0);
    setIndex((prev) => (prev + delta + tracks.length) % tracks.length);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.stopPropagation();
    const val = Number(e.target.value);
    if (audioRef.current && Number.isFinite(val)) {
      audioRef.current.currentTime = val;
      setCurrentTime(val);
    }
  };

  const isRetro = frameStyle === 'retro' || frameStyle === 'inherit';
  const deckStyle: React.CSSProperties = {
    ...(bgColor ? { background: bgColor } : {}),
    ...(textColor ? { color: textColor } : {}),
  };

  return (
    <div
      className={`${styles.deck} ${styles[`style_${frameStyle}`]} ${compact ? styles.compact : ''} ${singleRow ? styles.singleRow : ''}`}
      style={deckStyle}
      data-theme-immune="true"
    >
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || 0)}
        onEnded={() => {
          if (tracks.length > 1) {
            setIndex((prev) => (prev + 1) % tracks.length);
          } else {
            setPlaying(false);
          }
        }}
      />

      {singleRow ? (
        <div className={styles.singleRowInner}>
          <div className={`${styles.screen} ${styles.singleRowScreen}`}>
            <div className={styles.trackRow}>
              <div className={`${styles.eq} ${isPlaying ? styles.eqActive : ''}`} aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
              <div className={styles.trackMeta}>
                <div className={styles.trackTitle}>
                  {current ? current.title : title || 'No tracks yet'}
                </div>
                <div className={styles.singleRowMeta}>
                  {fmtTime(currentTime)} / {fmtTime(duration)}
                </div>
              </div>
            </div>
          </div>
          <div className={styles.singleRowCtrls}>
            {tracks.length > 1 && (
              <button
                type="button"
                className={styles.ctrlBtn}
                disabled={disabled}
                onClick={(e) => stepTrack(-1, e)}
                aria-label="Previous track"
              >
                ⏮
              </button>
            )}
            <button
              type="button"
              className={`${styles.ctrlBtn} ${styles.playBtn}`}
              style={accentColor ? { background: accentColor, borderColor: accentColor, color: '#ffffff' } : undefined}
              disabled={disabled || !current}
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? '❚❚' : '▶'}
            </button>
            {tracks.length > 1 && (
              <button
                type="button"
                className={styles.ctrlBtn}
                disabled={disabled}
                onClick={(e) => stepTrack(1, e)}
                aria-label="Next track"
              >
                ⏭
              </button>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Top Display / LCD Screen */}
          <div className={styles.screen}>
            <div className={styles.screenHeader}>
              <span className={styles.badge}>
                {isPlaying ? '▶ PLAY' : isRetro ? '■ READY' : '♪ AUDIO'}
              </span>
              <span className={styles.time}>
                {fmtTime(currentTime)} / {fmtTime(duration)}
              </span>
            </div>

            <div className={styles.trackRow}>
              <div className={`${styles.eq} ${isPlaying ? styles.eqActive : ''}`} aria-hidden="true">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className={styles.trackMeta}>
                <div className={styles.trackTitle}>
                  {current ? current.title : title || 'No tracks yet'}
                </div>
                {!compact && (
                  <div className={styles.trackSub}>
                    {current?.artist
                      ? current.artist
                      : tracks.length > 0
                        ? `Track ${safeIdx + 1} of ${tracks.length}`
                        : 'Upload MP3 / audio to play'}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Scrubber */}
          <input
            type="range"
            min={0}
            max={duration || 100}
            value={Math.min(currentTime, duration || 100)}
            onChange={handleSeek}
            onClick={(e) => e.stopPropagation()}
            disabled={disabled || !current || duration <= 0}
            className={styles.scrubber}
            style={accentColor ? { accentColor } : undefined}
            aria-label="Seek track"
          />

          {/* Transport Controls */}
          <div className={styles.controls}>
            <button
              type="button"
              className={styles.ctrlBtn}
              disabled={disabled || tracks.length <= 1}
              onClick={(e) => stepTrack(-1, e)}
              aria-label="Previous track"
            >
              ⏮
            </button>
            <button
              type="button"
              className={`${styles.ctrlBtn} ${styles.playBtn}`}
              style={accentColor ? { background: accentColor, borderColor: accentColor, color: '#ffffff' } : undefined}
              disabled={disabled || !current}
              onClick={togglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
            >
              {isPlaying ? '❚❚' : '▶'}
            </button>
            <button
              type="button"
              className={styles.ctrlBtn}
              disabled={disabled || tracks.length <= 1}
              onClick={(e) => stepTrack(1, e)}
              aria-label="Next track"
            >
              ⏭
            </button>
          </div>
        </>
      )}
    </div>
  );
}
