import { beforeEach, expect, test } from 'vitest';
import { useUndoStore } from './undoStore';

beforeEach(() => {
  useUndoStore.getState().clear();
});

test('undo and redo step backward and forward through recorded actions', async () => {
  let value = 'initial';

  useUndoStore.getState().record({
    label: 'Rename item',
    undo: () => { value = 'initial'; },
    redo: () => { value = 'renamed'; },
  });
  value = 'renamed';

  expect(useUndoStore.getState().canUndo).toBe(true);
  expect(useUndoStore.getState().canRedo).toBe(false);
  expect(useUndoStore.getState().undoLabel).toBe('Rename item');

  const didUndo = await useUndoStore.getState().undo();
  expect(didUndo).toBe(true);
  expect(value).toBe('initial');
  expect(useUndoStore.getState().canUndo).toBe(false);
  expect(useUndoStore.getState().canRedo).toBe(true);
  expect(useUndoStore.getState().toast?.text).toBe('↶ Undid: Rename item');

  const didRedo = await useUndoStore.getState().redo();
  expect(didRedo).toBe(true);
  expect(value).toBe('renamed');
  expect(useUndoStore.getState().canUndo).toBe(true);
  expect(useUndoStore.getState().canRedo).toBe(false);
  expect(useUndoStore.getState().toast?.text).toBe('↷ Redid: Rename item');
});

test('recording a new action clears the redo stack', async () => {
  let count = 0;

  useUndoStore.getState().record({
    label: 'Step 1',
    undo: () => { count = 0; },
    redo: () => { count = 1; },
  });
  count = 1;

  await useUndoStore.getState().undo();
  expect(count).toBe(0);
  expect(useUndoStore.getState().canRedo).toBe(true);

  useUndoStore.getState().record({
    label: 'Step 2',
    undo: () => { count = 0; },
    redo: () => { count = 2; },
  });
  count = 2;

  expect(useUndoStore.getState().canRedo).toBe(false);
  expect(useUndoStore.getState().undoLabel).toBe('Step 2');
});

test('coalesces rapid edits with the same coalesceKey into one step', async () => {
  let pos = 0;

  useUndoStore.getState().record({
    label: 'Move icon',
    coalesceKey: 'move:item-1',
    coalesceMs: 1000,
    undo: () => { pos = 0; },
    redo: () => { pos = 1; },
  });
  pos = 1;

  useUndoStore.getState().record({
    label: 'Move icon',
    coalesceKey: 'move:item-1',
    coalesceMs: 1000,
    undo: () => { pos = 1; },
    redo: () => { pos = 5; },
  });
  pos = 5;

  expect(useUndoStore.getState().past).toHaveLength(1);

  await useUndoStore.getState().undo();
  expect(pos).toBe(0);

  await useUndoStore.getState().redo();
  expect(pos).toBe(5);
});

test('ignores nested record calls while undo or redo is applying', async () => {
  let state = 'a';

  const setStateWithRecord = (next: string) => {
    const prev = state;
    state = next;
    useUndoStore.getState().record({
      label: `Set ${next}`,
      undo: () => setStateWithRecord(prev),
      redo: () => setStateWithRecord(next),
    });
  };

  setStateWithRecord('b');
  expect(useUndoStore.getState().past).toHaveLength(1);

  await useUndoStore.getState().undo();
  expect(state).toBe('a');
  expect(useUndoStore.getState().past).toHaveLength(0);
  expect(useUndoStore.getState().future).toHaveLength(1);

  await useUndoStore.getState().redo();
  expect(state).toBe('b');
  expect(useUndoStore.getState().past).toHaveLength(1);
  expect(useUndoStore.getState().future).toHaveLength(0);
});
