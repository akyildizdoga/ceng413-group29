import { describe, it, expect } from 'vitest';
import { moveVisible } from './useReorder';

describe('manual ordering', () => {
  it.each([
    ['a', 'c', ['b', 'hidden', 'c', 'a']],
    ['c', 'a', ['c', 'hidden', 'a', 'b']],
    ['b', 'a', ['b', 'hidden', 'a', 'c']],
    ['b', 'b', undefined],
    ['hidden', 'b', undefined],
    ['c', 'missing', undefined],
  ] as const)('moves %s to %s while retaining filtered positions', (from, to, expected) => {
    const original = ['a', 'hidden', 'b', 'c'];
    expect(moveVisible(original, ['a', 'b', 'c'], from, to)).toEqual(expected);
    expect(original).toEqual(['a', 'hidden', 'b', 'c']);
  });
});
