import { expect, test } from 'vitest';
import { classifyEmbed, extractEmbeds, parseRichSegments } from './richLinks';

test('parseRichSegments turns http(s), www, and /@handles into links while preserving trailing punctuation', () => {
  const segs = parseRichSegments('Check https://example.com/hello! Also www.wikipedia.org and /@meow.');
  expect(segs).toEqual([
    { kind: 'text', value: 'Check ' },
    { kind: 'link', label: 'https://example.com/hello', href: 'https://example.com/hello', external: true },
    { kind: 'text', value: '! Also ' },
    { kind: 'link', label: 'www.wikipedia.org', href: 'https://www.wikipedia.org', external: true },
    { kind: 'text', value: ' and ' },
    { kind: 'link', label: '/@meow', href: '/@meow', external: false },
    { kind: 'text', value: '.' },
  ]);
});

test('classifyEmbed recognizes YouTube, Spotify, direct images, and general web links', () => {
  expect(classifyEmbed('https://youtu.be/dQw4w9WgXcQ')).toEqual({
    kind: 'youtube',
    videoId: 'dQw4w9WgXcQ',
    url: 'https://youtu.be/dQw4w9WgXcQ',
  });

  expect(classifyEmbed('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5')).toEqual({
    kind: 'youtube',
    videoId: 'dQw4w9WgXcQ',
    url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=5',
  });

  expect(classifyEmbed('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT')).toEqual({
    kind: 'spotify',
    embedUrl: 'https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT?utm_source=generator',
    height: 80,
    url: 'https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT',
  });

  expect(classifyEmbed('https://cdn.example.com/cat.gif')).toEqual({
    kind: 'image',
    url: 'https://cdn.example.com/cat.gif',
  });

  expect(classifyEmbed('https://cloudflare.com/workers')).toEqual({
    kind: 'web',
    url: 'https://cloudflare.com/workers',
    domain: 'cloudflare.com',
  });
});

test('extractEmbeds deduplicates URLs and enforces max limit', () => {
  const embeds = extractEmbeds(
    'https://youtu.be/dQw4w9WgXcQ https://youtu.be/dQw4w9WgXcQ https://cdn.example.com/a.png https://cloudflare.com',
    2
  );
  expect(embeds).toHaveLength(2);
  expect(embeds[0].kind).toBe('youtube');
  expect(embeds[1].kind).toBe('image');
});
