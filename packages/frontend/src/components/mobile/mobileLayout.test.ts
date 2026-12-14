import { describe, expect, test } from 'vitest';
import type { DesktopItem, MobileLayoutBlock, UserProfile } from '../../types';
import {
  applyPresetToBlock,
  buildAutoMobileLayout,
  createPresetFromBlock,
  insertBlockAt,
  parseMobileEmbedUrl,
  placeBlockAt,
  pointerToGridCell,
  resolveMobileLayout,
} from './mobileLayout';

function makeItem(overrides: Partial<DesktopItem> & Pick<DesktopItem, 'id' | 'type' | 'name'>): DesktopItem {
  return {
    parentId: null,
    position: { x: 0, y: 0 },
    isPublic: true,
    createdAt: 1,
    updatedAt: 1,
    ...overrides,
  };
}

describe('mobileLayout auto-translation and resolution', () => {
  test('auto-translates desktop items into a sketch-style mixed-shape board', () => {
    const items: DesktopItem[] = [
      makeItem({ id: 'img-1', type: 'image', name: 'Sunset.png', r2Key: 'u1/a/sunset.png' }),
      makeItem({ id: 'img-2', type: 'image', name: 'Cat.png', r2Key: 'u1/b/cat.png' }),
      makeItem({ id: 'fld-1', type: 'folder', name: 'Photos' }),
      makeItem({ id: 'fld-2', type: 'folder', name: 'Zines' }),
      makeItem({ id: 'aud-1', type: 'audio', name: 'lofi.mp3', r2Key: 'u1/c/lofi.mp3' }),
      makeItem({
        id: 'note-1',
        type: 'widget',
        name: 'Mood',
        widgetType: 'sticky-note',
        widgetConfig: { color: '#fff49c', text: 'listening to shoegaze' },
      }),
      makeItem({ id: 'stk-1', type: 'sticker', name: 'Kitty', customIcon: 'builtin:kitty' }),
    ];

    const layout = buildAutoMobileLayout(items, null, false);
    expect(layout.customized).toBe(false);
    // Row 1: square image + circle folder
    expect(layout.blocks[0]).toMatchObject({ itemId: 'img-1', colSpan: 2, rowSpan: 2, shape: 'rect' });
    expect(layout.blocks[1]).toMatchObject({ itemId: 'fld-1', colSpan: 2, rowSpan: 2, shape: 'circle' });
    // Row 2: slim 1x2 sticky note + wide 3x2 audio module
    expect(layout.blocks[2]).toMatchObject({ itemId: 'note-1', colSpan: 1, rowSpan: 2 });
    expect(layout.blocks[3]).toMatchObject({ itemId: 'aud-1', colSpan: 3, rowSpan: 2, shape: 'window' });
    // Row 3: second image + oval folder
    expect(layout.blocks[4]).toMatchObject({ itemId: 'img-2', colSpan: 2, rowSpan: 2, shape: 'rect' });
    expect(layout.blocks[5]).toMatchObject({ itemId: 'fld-2', colSpan: 2, rowSpan: 2, shape: 'oval' });
    // Stickers carry over to mobile overlay
    expect(layout.stickers).toHaveLength(1);
    expect(layout.stickers?.[0].src).toBe('builtin:kitty');
  });

  test('resolveMobileLayout preserves custom layout and prunes private items in visitor mode', () => {
    const items: DesktopItem[] = [
      makeItem({ id: 'pub-img', type: 'image', name: 'Public.png', isPublic: true }),
      makeItem({ id: 'priv-img', type: 'image', name: 'Secret.png', isPublic: false }),
    ];
    const profile: UserProfile = {
      uid: 'u1',
      username: 'alice',
      displayName: 'Alice',
      createdAt: 1,
      mobileLayout: {
        customized: true,
        themeStyle: 'scrapbook',
        gap: 'airy',
        blocks: [
          { id: 'b1', kind: 'item', itemId: 'pub-img', colSpan: 2, rowSpan: 2, shape: 'polaroid' },
          { id: 'b2', kind: 'item', itemId: 'priv-img', colSpan: 2, rowSpan: 2, shape: 'oval' },
          { id: 'b3', kind: 'music-deck', colSpan: 4, rowSpan: 2, shape: 'window' },
        ],
      },
    };

    const ownerResolved = resolveMobileLayout(profile, items, false);
    expect(ownerResolved.blocks.map((b) => b.id)).toEqual(['b1', 'b2', 'b3']);

    const visitorResolved = resolveMobileLayout(profile, items, true);
    expect(visitorResolved.blocks.map((b) => b.id)).toEqual(['b1', 'b3']);
    expect(visitorResolved.themeStyle).toBe('scrapbook');
  });

  test('placeBlockAt allows intentional empty gaps and nudges only colliding blocks', () => {
    const initial: MobileLayoutBlock[] = [
      { id: 'a', kind: 'status', col: 1, row: 1, colSpan: 2, rowSpan: 2, shape: 'rect' },
      { id: 'b', kind: 'status', col: 3, row: 1, colSpan: 2, rowSpan: 2, shape: 'circle' },
    ];

    // Move 'a' to row 5, col 3 (leaving rows 1..4 on left intentionally empty!)
    const moved = placeBlockAt(initial, 'a', 3, 5);
    expect(moved.find((x) => x.id === 'a')).toMatchObject({ col: 3, row: 5 });
    expect(moved.find((x) => x.id === 'b')).toMatchObject({ col: 3, row: 1 });

    // Now move 'a' right onto 'b' at (3, 1) -> 'a' wins (3, 1), 'b' shifts down to row 3
    const collided = placeBlockAt(moved, 'a', 3, 1);
    expect(collided.find((x) => x.id === 'a')).toMatchObject({ col: 3, row: 1 });
    expect(collided.find((x) => x.id === 'b')).toMatchObject({ col: 3, row: 3 });
  });

  test('insertBlockAt drops a file into a specific chosen cell and pointerToGridCell clamps cleanly', () => {
    const existing: MobileLayoutBlock[] = [
      { id: 'a', kind: 'status', col: 1, row: 1, colSpan: 2, rowSpan: 2, shape: 'rect' },
    ];
    const added = insertBlockAt(
      existing,
      { id: 'new-1', kind: 'music-deck', colSpan: 3, rowSpan: 2, shape: 'window' },
      2,
      3
    );
    expect(added.find((x) => x.id === 'new-1')).toMatchObject({ col: 2, row: 3, colSpan: 3, rowSpan: 2 });
    expect(added.find((x) => x.id === 'a')).toMatchObject({ col: 1, row: 1 });

    // Far right pointer for a 3-col block clamps to col 2 (2 + 3 - 1 = 4)
    const cell = pointerToGridCell(380, 180, { left: 0, top: 0, width: 360 }, 8, 3, 2, 10);
    expect(cell.col).toBe(2);
    expect(cell.row).toBeGreaterThanOrEqual(1);
  });

  test('presets capture block colors/shape/tilt and apply cleanly to new blocks', () => {
    const source: MobileLayoutBlock = {
      id: 'src',
      kind: 'status',
      col: 1,
      row: 1,
      colSpan: 2,
      rowSpan: 2,
      shape: 'polaroid',
      frameStyle: 'scrapbook',
      tilt: -3,
      bgColor: '#ffe4f1',
      textColor: '#4a1530',
      borderColor: '#f472b6',
      accentColor: '#ec4899',
    };
    const preset = createPresetFromBlock('Pink Polaroid', source, 'p1');
    expect(preset).toMatchObject({
      id: 'p1',
      name: 'Pink Polaroid',
      shape: 'polaroid',
      frameStyle: 'scrapbook',
      tilt: -3,
      bgColor: '#ffe4f1',
      textColor: '#4a1530',
      borderColor: '#f472b6',
      accentColor: '#ec4899',
    });

    const target: MobileLayoutBlock = {
      id: 'tgt',
      kind: 'item',
      itemId: 'img-1',
      col: 3,
      row: 1,
      colSpan: 2,
      rowSpan: 2,
      shape: 'rect',
    };
    const styled = applyPresetToBlock(target, preset);
    expect(styled).toMatchObject({
      id: 'tgt',
      itemId: 'img-1',
      col: 3,
      row: 1,
      shape: 'polaroid',
      frameStyle: 'scrapbook',
      tilt: -3,
      bgColor: '#ffe4f1',
      textColor: '#4a1530',
      borderColor: '#f472b6',
      accentColor: '#ec4899',
    });
  });

  test('parseMobileEmbedUrl converts Spotify, YouTube, and SoundCloud links safely and rejects arbitrary URLs', () => {
    expect(parseMobileEmbedUrl('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT?si=123')).toEqual({
      provider: 'spotify',
      embedUrl: 'https://open.spotify.com/embed/track/4cOdK2wGLETKBW3PvgPWqT?utm_source=generator',
    });
    expect(parseMobileEmbedUrl('https://youtu.be/dQw4w9WgXcQ')).toEqual({
      provider: 'youtube',
      embedUrl: 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ',
    });
    expect(parseMobileEmbedUrl('https://soundcloud.com/artist/track-name')?.provider).toBe('soundcloud');
    expect(parseMobileEmbedUrl('javascript:alert(1)')).toBeNull();
    expect(parseMobileEmbedUrl('https://evil.example.com/phish')).toBeNull();
  });
});
