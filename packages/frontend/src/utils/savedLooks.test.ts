import { describe, test, expect, beforeEach, vi } from 'vitest';
import { loadSavedLooks, saveLookSnapshot, deleteSavedLook, ROOM_TEMPLATES } from './savedLooks';

describe('savedLooks wardrobe', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    });
  });

  test('saves, lists, and deletes personal look snapshots cleanly', () => {
    expect(loadSavedLooks()).toEqual([]);

    const afterSave = saveLookSnapshot(
      'Night Study',
      {
        accentColor: '#7AA2F7',
        desktopColor: '#1A1B26',
        windowBgColor: '#24283B',
        titleBarBgColor: 'linear-gradient(180deg, #101820, #24283B)',
      },
      'dots',
      'cover'
    );
    expect(afterSave).toHaveLength(1);
    expect(afterSave[0].name).toBe('Night Study');
    expect(afterSave[0].preview.titleBar).toBe('#101820');
    expect(afterSave[0].wallpaper).toBe('dots');

    const loaded = loadSavedLooks();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].id).toBe(afterSave[0].id);

    const afterDelete = deleteSavedLook(afterSave[0].id);
    expect(afterDelete).toHaveLength(0);
    expect(loadSavedLooks()).toEqual([]);
  });

  test('caps wardrobe to 12 slots and exposes 5 room templates', () => {
    for (let i = 0; i < 15; i++) {
      saveLookSnapshot(`Look ${i}`, { accentColor: '#FF6B9D' }, 'default', 'cover');
    }
    expect(loadSavedLooks()).toHaveLength(12);
    expect(ROOM_TEMPLATES.length).toBeGreaterThanOrEqual(5);
  });
});
