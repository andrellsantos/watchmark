import { describe, expect, it } from 'vitest';
import { visibleRange } from '../src/options/rows';

describe('visibleRange (SF-9)', () => {
  it.each([
    [0, 450, 45, 5000, [0, 20]],
    [45000, 450, 45, 5000, [990, 1020]],
    [999999, 450, 45, 5000, [4980, 5000]], // a scrollTop past the end is clamped
    [0, 450, 45, 0, [0, 0]],
    [0, 450, 45, 3, [0, 3]],
    [0, 450, 45, 5000, [0, 20]],
  ])('scrollTop %i, viewport %i, row %i, %i rows -> %j', (top, view, row, count, range) => {
    expect(visibleRange(top, view, row, count)).toEqual(range);
  });

  it('overscan is a parameter', () => {
    expect(visibleRange(4500, 450, 45, 5000, 0)).toEqual([100, 110]);
  });
});
