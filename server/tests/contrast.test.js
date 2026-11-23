import { describe, expect, it } from 'vitest';
import {
  blend,
  contrastRatio,
  isLargeText,
  parseColor,
  rawContrastRatio,
  relativeLuminance,
  requiredRatio,
} from '../src/utils/contrast.js';

const black = { r: 0, g: 0, b: 0, a: 1 };
const white = { r: 255, g: 255, b: 255, a: 1 };

describe('parseColor', () => {
  it('parses rgb and rgba', () => {
    expect(parseColor('rgb(10, 20, 30)')).toEqual({ r: 10, g: 20, b: 30, a: 1 });
    expect(parseColor('rgba(10, 20, 30, 0.5)')).toEqual({ r: 10, g: 20, b: 30, a: 0.5 });
    expect(parseColor('rgb(10 20 30 / 25%)')).toEqual({ r: 10, g: 20, b: 30, a: 0.25 });
  });

  it('parses hex and transparent', () => {
    expect(parseColor('#777777')).toEqual({ r: 119, g: 119, b: 119, a: 1 });
    expect(parseColor('#fff')).toEqual(white);
    expect(parseColor('transparent').a).toBe(0);
  });

  it('returns null for unknown formats', () => {
    expect(parseColor('oklch(50% 0.1 120)')).toBeNull();
    expect(parseColor('')).toBeNull();
  });
});

describe('contrast math', () => {
  it('relative luminance is 0 for black and 1 for white', () => {
    expect(relativeLuminance(black)).toBe(0);
    expect(relativeLuminance(white)).toBe(1);
  });

  it('black on white is 21', () => {
    expect(contrastRatio(black, white)).toBe(21);
    expect(contrastRatio(white, black)).toBe(21);
  });

  it('white on white is 1', () => {
    expect(contrastRatio(white, white)).toBe(1);
  });

  it('#777777 on white is about 4.48: fails normal text, passes large', () => {
    const gray = parseColor('#777777');
    expect(contrastRatio(gray, white)).toBe(4.48);
    expect(rawContrastRatio(gray, white)).toBeLessThan(requiredRatio(false));
    expect(rawContrastRatio(gray, white)).toBeGreaterThanOrEqual(requiredRatio(true));
  });

  it('blends rgba(0,0,0,0.5) over white to rgb(128,128,128)', () => {
    const result = blend(parseColor('rgba(0, 0, 0, 0.5)'), white);
    expect([result.r, result.g, result.b].map(Math.round)).toEqual([128, 128, 128]);
    expect(result.a).toBe(1);
  });
});

describe('isLargeText', () => {
  it('treats 24px normal text as large', () => {
    expect(isLargeText(24, 400)).toBe(true);
  });

  it('treats 19px bold text as large', () => {
    expect(isLargeText(19, 700)).toBe(true);
  });

  it('does not treat 18px bold text as large', () => {
    expect(isLargeText(18, 700)).toBe(false);
  });

  it('requires 3:1 for large text and 4.5:1 otherwise', () => {
    expect(requiredRatio(true)).toBe(3);
    expect(requiredRatio(false)).toBe(4.5);
  });
});
