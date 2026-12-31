import { describe, expect, test } from '@jest/globals';

import { revealOffset } from '../reveal-offset';

const base = { height: 50, scroll: 0, view: 300, content: 800 };

describe('revealOffset', () => {
  test('leaves a field that is in view alone', () => {
    expect(revealOffset({ ...base, top: 100 })).toBeNull();
  });

  test('scrolls a field up from behind the keyboard, with room below it', () => {
    expect(revealOffset({ ...base, top: 400 })).toBe(400 + 50 + 72 - 300);
  });

  test('stops at the end of the content', () => {
    expect(revealOffset({ ...base, top: 740 })).toBe(500);
  });

  test('scrolls back to a field above the view', () => {
    expect(revealOffset({ ...base, top: 100, scroll: 400 })).toBe(84);
  });

  test('shows the start of a field taller than the view', () => {
    expect(revealOffset({ ...base, top: 200, height: 400 })).toBe(184);
  });

  test('does nothing when everything fits', () => {
    expect(revealOffset({ ...base, top: 200, content: 280 })).toBeNull();
  });
});
