/**
 * RichTextWithEmbeds — Renders plain text with clickable URLs + rich embeds
 * (YouTube click-to-play, Spotify player, direct images/GIFs, and Open Graph link cards).
 */

import { useEffect, useMemo, useState } from 'react';
import { fetchLinkPreview, type LinkPreview } from '../../services/social';
import { extractEmbeds, parseRichSegments, type EmbedDescriptor } from '../../utils/richLinks';
import styles from './RichTextWithEmbeds.module.css';

interface RichTextWithEmbedsProps {
  text: string;
  /** Use 'inverted' inside accent-colored outgoing DM bubbles so links stay high-contrast. */
  tone?: 'default' | 'inverted';
  /** Fetch Open Graph metadata for general web links via /api/social/link-preview. */
  enableWebPreviews?: boolean;
  /** Maximum number of embed cards rendered per message. */
  maxEmbeds?: number;
}

const MAX_PREVIEW_CACHE = 200;
const FAILED_PREVIEW_TTL_MS = 60_000;
const previewCache = new Map<string, { data: LinkPreview | null; cachedAt: number }>();
const inflightPreviews = new Map<string, Promise<LinkPreview | null>>();

function getCachedPreview(url: string): { hit: true; data: LinkPreview | null } | { hit: false } {
  const entry = previewCache.get(url);
  if (!entry) return { hit: false };
  if (entry.data === null && Date.now() - entry.cachedAt > FAILED_PREVIEW_TTL_MS) {
    previewCache.delete(url);
    return { hit: false };
  }
  return { hit: true, data: entry.data };
}

function setCachedPreview(url: string, data: LinkPreview | null): void {
  if (previewCache.size >= MAX_PREVIEW_CACHE) {
    const oldestKey = previewCache.keys().next().value;
    if (oldestKey !== undefined) previewCache.delete(oldestKey);
  }
  previewCache.set(url, { data, cachedAt: Date.now() });
}

function loadPreviewCached(url: string): Promise<LinkPreview | null> {
  const cached = getCachedPreview(url);
  if (cached.hit) return Promise.resolve(cached.data);
  const existing = inflightPreviews.get(url);
  if (existing) return existing;

  const req = fetchLinkPreview(url)
    .then((data) => {
      setCachedPreview(url, data);
      inflightPreviews.delete(url);
      return data;
    })
    .catch(() => {
      setCachedPreview(url, null);
      inflightPreviews.delete(url);
      return null;
    });
  inflightPreviews.set(url, req);
  return req;
}

function YouTubeEmbed({ videoId, url }: { videoId: string; url: string }) {
  const [playing, setPlaying] = useState(false);

  if (playing) {
    return (
      <div className={styles.videoFrame}>
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1`}
          title="YouTube video"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className={styles.iframe}
        />
      </div>
    );
  }

  return (
    <button
      type="button"
      className={styles.ytCard}
      onClick={() => setPlaying(true)}
      title={`Play YouTube video (${url})`}
    >
      <img
        src={`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`}
        alt="YouTube preview"
        className={styles.ytThumb}
        loading="lazy"
      />
      <span className={styles.ytPlayBtn} aria-hidden="true">▶</span>
      <span className={styles.ytBadge}>YouTube</span>
    </button>
  );
}

function ImageEmbed({ url }: { url: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;

  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={styles.imageLink}
      title="Open image in new tab"
    >
      <img
        src={url}
        alt="Embedded media"
        className={styles.imagePreview}
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </a>
  );
}

function WebPreviewCard({ url, domain }: { url: string; domain: string }) {
  const [preview, setPreview] = useState<LinkPreview | null | undefined>(() => {
    const cached = getCachedPreview(url);
    return cached.hit ? cached.data : undefined;
  });
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    if (preview !== undefined) return;
    let cancelled = false;
    void loadPreviewCached(url).then((data) => {
      if (!cancelled) setPreview(data);
    });
    return () => {
      cancelled = true;
    };
  }, [url, preview]);

  if (!preview) return null;

  return (
    <a
      href={preview.url || url}
      target="_blank"
      rel="noopener noreferrer"
      className={styles.webCard}
    >
      {preview.image && !imgFailed && (
        <img
          src={preview.image}
          alt=""
          className={styles.webCardImage}
          loading="lazy"
          onError={() => setImgFailed(true)}
        />
      )}
      <div className={styles.webCardBody}>
        <span className={styles.webCardSite}>{preview.siteName || preview.domain || domain}</span>
        <span className={styles.webCardTitle}>{preview.title}</span>
        {preview.description && (
          <span className={styles.webCardDesc}>{preview.description}</span>
        )}
      </div>
    </a>
  );
}

function EmbedItem({
  embed,
  enableWebPreviews,
}: {
  embed: EmbedDescriptor;
  enableWebPreviews: boolean;
}) {
  switch (embed.kind) {
    case 'youtube':
      return <YouTubeEmbed videoId={embed.videoId} url={embed.url} />;
    case 'spotify':
      return (
        <div className={styles.spotifyFrame} style={{ height: embed.height }}>
          <iframe
            src={embed.embedUrl}
            title="Spotify player"
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
            loading="lazy"
            className={styles.iframe}
          />
        </div>
      );
    case 'image':
      return <ImageEmbed url={embed.url} />;
    case 'web':
      return enableWebPreviews ? <WebPreviewCard url={embed.url} domain={embed.domain} /> : null;
  }
}

export function RichTextWithEmbeds({
  text,
  tone = 'default',
  enableWebPreviews = true,
  maxEmbeds = 2,
}: RichTextWithEmbedsProps) {
  const segments = useMemo(() => parseRichSegments(text), [text]);
  const embeds = useMemo(() => extractEmbeds(text, maxEmbeds), [text, maxEmbeds]);

  return (
    <div className={styles.root}>
      <div className={styles.text}>
        {segments.map((seg, idx) =>
          seg.kind === 'text' ? (
            <span key={idx}>{seg.value}</span>
          ) : (
            <a
              key={idx}
              href={seg.href}
              target="_blank"
              rel="noopener noreferrer"
              className={tone === 'inverted' ? styles.linkInverted : styles.link}
            >
              {seg.label}
            </a>
          )
        )}
      </div>

      {embeds.length > 0 && (
        <div className={styles.embeds}>
          {embeds.map((embed) => (
            <EmbedItem
              key={`${embed.kind}:${embed.url}`}
              embed={embed}
              enableWebPreviews={enableWebPreviews}
            />
          ))}
        </div>
      )}
    </div>
  );
}
