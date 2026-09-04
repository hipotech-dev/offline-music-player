import { describe, it, expect } from 'vitest';
import { generateShuffleOrder } from './shuffle';

describe('generateShuffleOrder', () => {
  it('includes every index exactly once', () => {
    const order = generateShuffleOrder(20);
    expect(order).toHaveLength(20);
    expect(new Set(order).size).toBe(20);
    for (let i = 0; i < 20; i++) expect(order).toContain(i);
  });

  it('returns an empty array for an empty queue', () => {
    expect(generateShuffleOrder(0)).toEqual([]);
  });

  it('keeps the currently playing index first when provided', () => {
    const order = generateShuffleOrder(10, 4);
    expect(order[0]).toBe(4);
    expect(new Set(order).size).toBe(10);
  });

  it('produces a full permutation even with only one item', () => {
    expect(generateShuffleOrder(1)).toEqual([0]);
  });
});
