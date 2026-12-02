import { describe, expect, test } from 'vitest';
import {
  getCSSAutocompleteContext,
  getCSSAutocompleteSuggestions,
} from './cssAutocomplete';

const SAMPLE_VARS = [
  { name: '--accent', label: 'Accent color', value: '#7cc4ff', isColor: true },
  { name: '--eos-menubar-bg', label: 'Menu bar fill', value: '#111111', isColor: true },
];

const SAMPLE_ITEMS = [
  { slug: 'read-me-txt', name: 'Read Me.txt', type: 'text' },
  { slug: 'photos', name: 'Photos', type: 'folder' },
];

describe('getCSSAutocompleteContext', () => {
  test('detects class prefixes outside declaration values', () => {
    const ctx = getCSSAutocompleteContext('.menu', 5);
    expect(ctx).toEqual({ mode: 'class', tokenStart: 0, prefix: '.menu', inValue: false });
    // Decimal inside value must not trigger class autocomplete
    expect(getCSSAutocompleteContext('  opacity: 0.5', 14)).toBeNull();
  });

  test('detects attribute prefixes for [eos-name] and [eos-part]', () => {
    const ctx = getCSSAutocompleteContext('[eos-n', 6);
    expect(ctx).toEqual({ mode: 'attr', tokenStart: 0, prefix: '[eos-n', inValue: false });
  });

  test('detects CSS custom properties and distinguishes value vs property position', () => {
    const inVal = getCSSAutocompleteContext('  color: --acc', 14);
    expect(inVal?.mode).toBe('var');
    expect(inVal?.inValue).toBe(true);

    const alreadyVar = getCSSAutocompleteContext('  color: var(--acc', 18);
    expect(alreadyVar?.mode).toBe('var');
    expect(alreadyVar?.inValue).toBe(false);
  });
});

describe('getCSSAutocompleteSuggestions', () => {
  test('suggests desktop item slugs when typing [eos-name', () => {
    const ctx = getCSSAutocompleteContext('[eos-name="read', 15)!;
    const suggestions = getCSSAutocompleteSuggestions(ctx, SAMPLE_ITEMS, SAMPLE_VARS);
    expect(suggestions[0]?.insertText).toBe('[eos-name="read-me-txt"]');
  });

  test('wraps --var suggestions in var(...) when typing inside a declaration value', () => {
    const ctx = getCSSAutocompleteContext('  color: --acc', 14)!;
    const suggestions = getCSSAutocompleteSuggestions(ctx, SAMPLE_ITEMS, SAMPLE_VARS);
    expect(suggestions[0]?.insertText).toBe('var(--accent)');
    expect(suggestions[0]?.swatch).toBe('#7cc4ff');
  });
});
