/**
 * Pure URL parsing & embed classification for Messenger and Guestbook.
 */

export type RichSegment =
  | { kind: 'text'; value: string }
  | { kind: 'link'; label: string; href: string; external: boolean };

export type EmbedDescriptor =
  | { kind: 'youtube'; videoId: string; url: string }
  | { kind: 'spotify'; embedUrl: string; height: number; url: string }
  | { kind: 'image'; url: string }
  | { kind: 'web'; url: string; domain: string };

const TOKEN_RE = /(https?:\/\/[^\s<>"'`]+|\bwww\.[^\s<>"'`]+|(?<![a-zA-Z0-9])\/@[a-zA-Z0-9_-]{1,32})/g;
const TRAILING_PUNCT_RE = /[).,;:!?'"\]>}]+$/;
const IMAGE_EXT_RE = /\.(?:png|jpe?g|gif|webp|avif)$/i;
const YOUTUBE_ID_RE = /^[a-zA-Z0-9_-]{11}$/;
const SPOTIFY_PATH_RE = /^\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode)\/([a-zA-Z0-9]{10,40})(?:\/|$)/;

function trimTrailingPunct(raw: string): { core: string; trailing: string } {
  let core = raw;
  while (TRAILING_PUNCT_RE.test(core)) {
    const last = core.at(-1)!;
    if (last === ')' && core.split('(').length > core.split(')').length - 1) break;
    core = core.slice(0, -1);
  }
  return { core, trailing: raw.slice(core.length) };
}

export function parseRichSegments(text: string): RichSegment[] {
  if (!text) return [];
  const segments: RichSegment[] = [];
  const pushText = (value: string) => {
    if (!value) return;
    const prev = segments[segments.length - 1];
    if (prev && prev.kind === 'text') {
      prev.value += value;
    } else {
      segments.push({ kind: 'text', value });
    }
  };
  let cursor = 0;

  for (const match of text.matchAll(TOKEN_RE)) {
    const index = match.index ?? 0;
    if (index > cursor) {
      pushText(text.slice(cursor, index));
    }

    const raw = match[0];
    if (raw.startsWith('/@')) {
      segments.push({ kind: 'link', label: raw, href: raw, external: false });
      cursor = index + raw.length;
      continue;
    }

    const { core, trailing } = trimTrailingPunct(raw);
    const href = /^https?:\/\//i.test(core) ? core : `https://${core}`;
    let valid = false;
    try {
      const parsed = new URL(href);
      valid = parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      valid = false;
    }

    if (valid) {
      segments.push({ kind: 'link', label: core, href, external: true });
      pushText(trailing);
    } else {
      pushText(raw);
    }
    cursor = index + raw.length;
  }

  if (cursor < text.length) {
    pushText(text.slice(cursor));
  }
  return segments;
}

export function extractYouTubeId(url: URL): string | null {
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const id = url.pathname.slice(1).split('/')[0] || '';
    return YOUTUBE_ID_RE.test(id) ? id : null;
  }
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtube-nocookie.com') {
    if (url.pathname === '/watch') {
      const id = url.searchParams.get('v') || '';
      return YOUTUBE_ID_RE.test(id) ? id : null;
    }
    const shortsOrEmbed = /^\/(?:shorts|embed|live)\/([a-zA-Z0-9_-]{11})(?:\/|$)/.exec(url.pathname);
    if (shortsOrEmbed) return shortsOrEmbed[1];
  }
  return null;
}

export function classifyEmbed(rawUrl: string): EmbedDescriptor | null {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const ytId = extractYouTubeId(url);
  if (ytId) {
    return { kind: 'youtube', videoId: ytId, url: url.toString() };
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'open.spotify.com') {
    const sp = SPOTIFY_PATH_RE.exec(url.pathname);
    if (sp) {
      const [, kind, id] = sp;
      return {
        kind: 'spotify',
        embedUrl: `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator`,
        height: kind === 'track' || kind === 'episode' ? 80 : 152,
        url: url.toString(),
      };
    }
  }

  if (url.protocol === 'https:' && IMAGE_EXT_RE.test(url.pathname)) {
    return { kind: 'image', url: url.toString() };
  }

  if (host === 'localhost' || host.endsWith('.local') || /(^|\.)eternalos\.me$/i.test(host)) {
    return null;
  }

  return { kind: 'web', url: url.toString(), domain: host };
}

export function extractEmbeds(text: string, max = 2): EmbedDescriptor[] {
  const seen = new Set<string>();
  const embeds: EmbedDescriptor[] = [];

  for (const seg of parseRichSegments(text)) {
    if (seg.kind !== 'link' || !seg.external) continue;
    if (seen.has(seg.href)) continue;
    seen.add(seg.href);
    const desc = classifyEmbed(seg.href);
    if (desc) {
      embeds.push(desc);
      if (embeds.length >= max) break;
    }
  }
  return embeds;
}
