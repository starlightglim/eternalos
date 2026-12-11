/**
 * RoomSoundtrackPill — Compact click-to-play "Now Playing" ambient track pill
 * in the top Menu Bar (for both owner and /@username visitors).
 */

import { useEffect, useRef, useState } from 'react';
import { useAppearanceStore } from '../../stores/appearanceStore';
import { useDesktopStore } from '../../stores/desktopStore';
import { getFileUrl } from '../../services/api';
import { useFileTokenVersion } from '../../hooks/useFileToken';
import { setExternalAudioPlaying } from '../../utils/audioActivity';
import type { DesktopItem } from '../../types';

interface RoomSoundtrackPillProps {
  visitorItems?: DesktopItem[];
}

export function RoomSoundtrackPill({ visitorItems }: RoomSoundtrackPillProps) {
  const soundtrackId = useAppearanceStore((s) => s.appearance.designTokens?.['room.soundtrackItemId']);
  const ownerItems = useDesktopStore((s) => s.items);

  const sourceItems = visitorItems ?? ownerItems;
  const track =
    typeof soundtrackId === 'string' && soundtrackId.trim()
      ? sourceItems.find((i) => i.id === soundtrackId && i.type === 'audio' && !i.isTrashed && Boolean(i.r2Key))
      : undefined;

  if (!track || !track.r2Key) return null;

  return <ActiveSoundtrackButton name={track.name} r2Key={track.r2Key} />;
}

function ActiveSoundtrackButton({ name, r2Key }: { name: string; r2Key: string }) {
  const [playing, setPlaying] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  useFileTokenVersion();

  const trackUrl = getFileUrl(r2Key);
  const cleanName = name.replace(/\.[^.]+$/, '');

  useEffect(() => {
    setExternalAudioPlaying('room-soundtrack', playing, audioRef.current);
    return () => setExternalAudioPlaying('room-soundtrack', false);
  }, [playing]);

  useEffect(() => {
    return () => {
      const el = audioRef.current;
      if (el) {
        el.pause();
        el.src = '';
        audioRef.current = null;
      }
      setExternalAudioPlaying('room-soundtrack', false);
    };
  }, []);

  useEffect(() => {
    if (!trackUrl && audioRef.current) {
      audioRef.current.pause();
    }
  }, [trackUrl]);

  const togglePlay = () => {
    if (!audioRef.current) {
      const audio = new Audio();
      audio.crossOrigin = 'anonymous';
      audio.src = trackUrl;
      audio.loop = true;
      audio.volume = 0.55;
      audio.onended = () => setPlaying(false);
      audio.onpause = () => setPlaying(false);
      audio.onplay = () => setPlaying(true);
      audioRef.current = audio;
    } else if (audioRef.current.src !== trackUrl && !audioRef.current.src.endsWith(trackUrl)) {
      audioRef.current.src = trackUrl;
    }

    if (playing) {
      audioRef.current.pause();
    } else {
      audioRef.current.play().catch(() => setPlaying(false));
    }
  };

  return (
    <button
      type="button"
      onClick={togglePlay}
      title={playing ? `Pause "${cleanName}"` : `Play room soundtrack "${cleanName}"`}
      aria-pressed={playing}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        height: 'calc(100% - 4px)',
        maxWidth: 165,
        margin: '0 4px',
        padding: '0 8px',
        borderRadius: 999,
        border: '1px solid color-mix(in srgb, currentColor 28%, transparent)',
        background: playing
          ? 'var(--accent, var(--selection))'
          : 'color-mix(in srgb, currentColor 10%, transparent)',
        color: playing ? 'var(--selection-text, #ffffff)' : 'inherit',
        fontSize: 11,
        fontWeight: 600,
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}
    >
      <span aria-hidden="true">{playing ? '❚❚' : '♪'}</span>
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{cleanName}</span>
    </button>
  );
}
