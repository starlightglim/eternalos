import { useEffect, useState } from 'react';

/**
 * Lightweight global media playback + live BPM detector.
 * Tracks:
 *  1. Any playing, unmuted <audio> or <video> element in the DOM
 *     (AudioPlayer, VideoPlayer, etc.).
 *  2. External detached Audio instances registered via setExternalAudioPlaying
 *     (e.g. RoomSoundtrackPill).
 *
 * Uses Web Audio AnalyserNode on active media elements to detect bass/kick
 * onsets in real time and estimate BPM (clamped to 68–180 BPM) so the cat
 * mascot bops in sync with the music.
 */

const DEFAULT_BPM = 115;
const MIN_BPM = 68;
const MAX_BPM = 180;

const externalSources = new Map<string, HTMLMediaElement | null>();
const listeners = new Set<() => void>();

// Web Audio analyser state (lazy-initialized on first playback)
let sharedAudioCtx: AudioContext | null = null;
const connectedAnalysers = new WeakMap<HTMLMediaElement, AnalyserNode>();
const failedElements = new WeakSet<HTMLMediaElement>();

let currentBpm = DEFAULT_BPM;
let bpmTimer: number | null = null;
const energyHistory: number[] = [];
const peakTimes: number[] = [];
let lastPeakTime = 0;

function getPlayingMediaElements(): HTMLMediaElement[] {
  const result: HTMLMediaElement[] = [];
  const seen = new Set<HTMLMediaElement>();

  if (typeof document !== 'undefined') {
    const media = document.querySelectorAll('audio, video');
    for (let i = 0; i < media.length; i++) {
      const el = media[i] as HTMLMediaElement;
      if (!el.paused && !el.ended && !el.muted && el.volume > 0) {
        result.push(el);
        seen.add(el);
      }
    }
  }

  for (const el of externalSources.values()) {
    if (el && !seen.has(el) && !el.paused && !el.ended && !el.muted && el.volume > 0) {
      result.push(el);
      seen.add(el);
    }
  }

  return result;
}

export function isAnyAudioPlaying(): boolean {
  if (externalSources.size > 0) {
    for (const el of externalSources.values()) {
      if (!el || (!el.paused && !el.ended && !el.muted && el.volume > 0)) {
        return true;
      }
    }
  }
  return getPlayingMediaElements().length > 0;
}

export function getDetectedBpm(): number {
  return currentBpm;
}

function notifyListeners(): void {
  listeners.forEach((fn) => fn());
}

function ensureAnalyser(el: HTMLMediaElement): AnalyserNode | null {
  const existing = connectedAnalysers.get(el);
  if (existing) {
    if (sharedAudioCtx && sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    return existing;
  }
  if (failedElements.has(el)) return null;
  if (typeof window === 'undefined') return null;

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      sharedAudioCtx.resume().catch(() => {});
    }
    const source = sharedAudioCtx.createMediaElementSource(el);
    const analyser = sharedAudioCtx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.25;
    source.connect(analyser);
    analyser.connect(sharedAudioCtx.destination);
    connectedAnalysers.set(el, analyser);
    return analyser;
  } catch {
    failedElements.add(el);
    return null;
  }
}

function foldBpmToMusicalRange(rawBpm: number): number {
  let bpm = rawBpm;
  while (bpm < 72 && bpm > 0) bpm *= 2;
  while (bpm > 176) bpm /= 2;
  return Math.max(MIN_BPM, Math.min(MAX_BPM, bpm));
}

function estimateBpmFromPeaks(): number | null {
  if (peakTimes.length < 4) return null;

  // Gather candidate BPMs from adjacent and skip-1 inter-onset intervals
  const candidates: number[] = [];
  for (let i = 1; i < peakTimes.length; i++) {
    const dt = peakTimes[i] - peakTimes[i - 1];
    if (dt >= 240 && dt <= 1600) {
      candidates.push(foldBpmToMusicalRange(60000 / dt));
    }
  }
  if (candidates.length < 3) return null;

  // Find the densest cluster within ±6 BPM
  let bestCluster: number[] = [];
  for (let i = 0; i < candidates.length; i++) {
    const center = candidates[i];
    const cluster = candidates.filter((c) => Math.abs(c - center) <= 6);
    if (cluster.length > bestCluster.length) {
      bestCluster = cluster;
    }
  }

  if (bestCluster.length < 2) return null;
  bestCluster.sort((a, b) => a - b);
  return bestCluster[Math.floor(bestCluster.length / 2)];
}

function sampleBeatFrame(): void {
  const playingEls = getPlayingMediaElements();
  if (playingEls.length === 0) {
    stopBpmTracker();
    return;
  }

  const activeEl = playingEls[0];
  const analyser = ensureAnalyser(activeEl);
  if (!analyser) return;

  const bins = new Uint8Array(analyser.frequencyBinCount);
  analyser.getByteFrequencyData(bins);

  // Bass + low-mid kick energy (~40Hz–220Hz, bins 1..6 at 44.1/48kHz with fftSize 1024)
  let bassSum = 0;
  const maxBin = Math.min(8, bins.length);
  for (let i = 1; i < maxBin; i++) {
    bassSum += bins[i];
  }
  const energy = bassSum / Math.max(1, maxBin - 1);

  energyHistory.push(energy);
  if (energyHistory.length > 42) energyHistory.shift();

  let avg = 0;
  for (let i = 0; i < energyHistory.length; i++) avg += energyHistory[i];
  avg /= Math.max(1, energyHistory.length);

  const now = performance.now();
  // Detect sharp onset above rolling average with 250ms refractory period
  if (energyHistory.length >= 8 && energy > 36 && energy > avg * 1.28 && now - lastPeakTime >= 250) {
    lastPeakTime = now;
    peakTimes.push(now);
    if (peakTimes.length > 16) peakTimes.shift();

    const est = estimateBpmFromPeaks();
    if (est !== null) {
      // Smoothly converge to the detected BPM (snaps within ~3 beats, avoids jitter)
      const blended = Math.round(currentBpm * 0.65 + est * 0.35);
      if (Math.abs(blended - currentBpm) >= 2) {
        currentBpm = blended;
        notifyListeners();
      }
    }
  }
}

function startBpmTracker(): void {
  if (bpmTimer !== null || typeof window === 'undefined') return;
  bpmTimer = window.setInterval(sampleBeatFrame, 32);
}

function stopBpmTracker(): void {
  if (bpmTimer !== null && typeof window !== 'undefined') {
    window.clearInterval(bpmTimer);
    bpmTimer = null;
  }
  energyHistory.length = 0;
  peakTimes.length = 0;
  lastPeakTime = 0;
  if (currentBpm !== DEFAULT_BPM) {
    currentBpm = DEFAULT_BPM;
    notifyListeners();
  }
}

export function setExternalAudioPlaying(
  sourceId: string,
  playing: boolean,
  element?: HTMLMediaElement | null
): void {
  const had = externalSources.has(sourceId);
  if (playing) {
    externalSources.set(sourceId, element ?? null);
    startBpmTracker();
    if (!had) notifyListeners();
  } else if (had) {
    externalSources.delete(sourceId);
    if (!isAnyAudioPlaying()) stopBpmTracker();
    notifyListeners();
  }
}

export function useAudioBeatState(): { playing: boolean; bpm: number } {
  const [state, setState] = useState<{ playing: boolean; bpm: number }>(() => ({
    playing: isAnyAudioPlaying(),
    bpm: currentBpm,
  }));

  useEffect(() => {
    const update = () => {
      const playing = isAnyAudioPlaying();
      if (playing) {
        startBpmTracker();
      } else {
        stopBpmTracker();
      }
      const bpm = currentBpm;
      setState((prev) => (prev.playing === playing && prev.bpm === bpm ? prev : { playing, bpm }));
    };

    listeners.add(update);
    const events = ['play', 'pause', 'ended', 'volumechange', 'emptied'] as const;
    events.forEach((ev) => document.addEventListener(ev, update, true));

    update();
    const interval = window.setInterval(update, 1200);

    return () => {
      listeners.delete(update);
      events.forEach((ev) => document.removeEventListener(ev, update, true));
      window.clearInterval(interval);
    };
  }, []);

  return state;
}

export function useIsAudioPlaying(): boolean {
  return useAudioBeatState().playing;
}
