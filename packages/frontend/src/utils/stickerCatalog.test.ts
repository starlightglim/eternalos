import { describe, expect, test, beforeEach } from 'vitest';
import {
  ACHIEVEMENT_STICKERS,
  STARTER_STICKERS,
  getStickerArtworkUrl,
} from './stickerCatalog';
import { useStickerBookStore } from '../stores/stickerBookStore';

describe('stickerCatalog', () => {
  test('every starter pack sticker resolves to a valid SVG data URI', () => {
    expect(STARTER_STICKERS.length).toBeGreaterThanOrEqual(20);
    for (const sticker of STARTER_STICKERS) {
      const url = getStickerArtworkUrl(sticker.id, '#ff69b4', '#401830');
      expect(url, `missing artwork for ${sticker.id}`).toBeTruthy();
      expect(url?.startsWith('data:image/svg+xml,')).toBe(true);
    }
  });

  test('every achievement and airdrop badge resolves to a valid SVG data URI', () => {
    expect(ACHIEVEMENT_STICKERS.length).toBeGreaterThanOrEqual(5);
    for (const ach of ACHIEVEMENT_STICKERS) {
      const url = getStickerArtworkUrl(ach.id);
      expect(url, `missing badge artwork for ${ach.id}`).toBeTruthy();
      expect(url?.startsWith('data:image/svg+xml,')).toBe(true);
    }
  });
});

describe('useStickerBookStore', () => {
  beforeEach(() => {
    useStickerBookStore.setState({
      ownerUid: 'test-user',
      customStickers: [],
      claimedAirdrops: [],
      extraAirdrops: [],
      dragging: null,
      dragPos: { x: 0, y: 0 },
      dragOverDesktop: false,
    });
  });

  test('adds and removes user-created stickers', () => {
    const added = useStickerBookStore.getState().addCustomSticker({
      label: 'Lucky Star',
      dataUrl: 'data:image/png;base64,AAAA',
      width: 96,
      height: 96,
    });
    expect(useStickerBookStore.getState().customStickers).toHaveLength(1);
    expect(added.label).toBe('Lucky Star');

    useStickerBookStore.getState().removeCustomSticker(added.id);
    expect(useStickerBookStore.getState().customStickers).toHaveLength(0);
  });

  test('supports claiming built-in and future received airdrops', () => {
    useStickerBookStore.getState().claimAirdrop('badge:pioneer');
    expect(useStickerBookStore.getState().claimedAirdrops).toContain('badge:pioneer');

    useStickerBookStore.getState().receiveAirdrop({
      id: 'drop:summer-2026',
      label: 'Summer Wave',
      description: 'Special seasonal drop',
      rarity: 'legendary',
      airdropLabel: 'Summer Drop',
      artworkId: 'builtin:rainbow',
    });
    expect(useStickerBookStore.getState().extraAirdrops).toHaveLength(1);
    expect(useStickerBookStore.getState().extraAirdrops[0].claimed).toBe(false);

    useStickerBookStore.getState().claimAirdrop('drop:summer-2026');
    expect(useStickerBookStore.getState().extraAirdrops[0].claimed).toBe(true);
  });
});
