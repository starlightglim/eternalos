import { describe, expect, test } from 'vitest';
import type { DesktopItem, UserProfile } from '../../types';
import { buildAutoMobileLayout, resolveMobileLayout } from './mobileLayout';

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
});
