import { describe, expect, test, beforeEach } from 'vitest';
import { STARTER_STICKERS, getStickerArtworkUrl } from './stickerCatalog';
import { useStickerBookStore } from '../stores/stickerBookStore';

describe('stickerCatalog', () => {
  test('every built-in sticker resolves to a valid SVG data URI', () => {
    expect(STARTER_STICKERS.length).toBeGreaterThanOrEqual(20);
    for (const sticker of STARTER_STICKERS) {
      const url = getStickerArtworkUrl(sticker.id, '#ff69b4', '#401830');
      expect(url, `missing artwork for ${sticker.id}`).toBeTruthy();
      expect(url?.startsWith('data:image/svg+xml,')).toBe(true);
    }
  });
});

describe('useStickerBookStore', () => {
  beforeEach(() => {
    useStickerBookStore.setState({
      ownerUid: 'test-user',
      customStickers: [],
      airdrops: [],
      dragging: null,
      dragPos: { x: 0, y: 0 },
      dragOverDesktop: false,
    });
  });

  test('prepends uploaded PNG stickers and supports removal', () => {
    const first = useStickerBookStore.getState().addCustomSticker({
      label: 'First',
      dataUrl: 'data:image/png;base64,AAAA',
      width: 96,
      height: 96,
    });
    const second = useStickerBookStore.getState().addCustomSticker({
      label: 'Second',
      dataUrl: 'data:image/png;base64,BBBB',
      width: 96,
      height: 96,
    });
    const list = useStickerBookStore.getState().customStickers;
    expect(list).toHaveLength(2);
    expect(list[0].id).toBe(second.id);

    useStickerBookStore.getState().removeCustomSticker(first.id);
    expect(useStickerBookStore.getState().customStickers).toHaveLength(1);
  });

  test('stores future received airdrops deduplicated by id', () => {
    useStickerBookStore.getState().receiveAirdrop({
      id: 'drop:summer',
      label: 'Summer Wave',
      artworkId: 'builtin:rainbow',
    });
    useStickerBookStore.getState().receiveAirdrop({
      id: 'drop:summer',
      label: 'Summer Wave',
      artworkId: 'builtin:rainbow',
    });
    expect(useStickerBookStore.getState().airdrops).toHaveLength(1);
  });
});
