// Functions for calculating color contrast (WCAG 2.x).
// They don't use the browser, so they are easy to test.

export const WHITE = { r: 255, g: 255, b: 255, a: 1 };

// Turns "rgb(10, 20, 30)", "rgba(10, 20, 30, 0.5)", "#aabbcc" or "#abc" into { r, g, b, a }.
// Returns null if the color format is not supported.
export function parseColor(cssColor) {
  if (!cssColor) return null;
  let color = cssColor.trim().toLowerCase();

  if (color === 'transparent') {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  if (color.startsWith('#')) {
    return parseHex(color);
  }

  if (!color.startsWith('rgb(') && !color.startsWith('rgba(')) return null;
  if (!color.endsWith(')')) return null;

  // keep only what is inside the brackets
  color = color.slice(color.indexOf('(') + 1, color.length - 1);

  // the numbers can be separated by commas, spaces or "/" (newer css syntax)
  color = color.replaceAll(',', ' ').replaceAll('/', ' ');
  const parts = color.split(' ').filter((part) => part !== '');
  if (parts.length !== 3 && parts.length !== 4) return null;

  const r = Number(parts[0]);
  const g = Number(parts[1]);
  const b = Number(parts[2]);

  let a = 1;
  if (parts.length === 4) {
    if (parts[3].endsWith('%')) {
      a = Number(parts[3].slice(0, -1)) / 100;
    } else {
      a = Number(parts[3]);
    }
  }

  if (isNaN(r) || isNaN(g) || isNaN(b) || isNaN(a)) return null;
  if (a > 1) a = 1;

  return { r: r, g: g, b: b, a: a };
}

function parseHex(color) {
  let hex = color.slice(1);

  // short form: #abc is the same as #aabbcc
  if (hex.length === 3) {
    hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
  }
  if (hex.length !== 6) return null;

  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return null;

  return { r: r, g: g, b: b, a: 1 };
}

// Puts a see-through color on top of a solid background color and returns the result.
// Example: 50% black on white gives gray.
// The numbers are not rounded here, so mixing many layers stays accurate.
export function blend(foreground, background) {
  let alpha = foreground.a;
  if (alpha === undefined) alpha = 1;

  return {
    r: foreground.r * alpha + background.r * (1 - alpha),
    g: foreground.g * alpha + background.g * (1 - alpha),
    b: foreground.b * alpha + background.b * (1 - alpha),
    a: 1,
  };
}

// helper for relativeLuminance: converts one 0-255 channel to the linear value
function channelToLinear(value) {
  const c = value / 255;
  if (c <= 0.04045) {
    return c / 12.92;
  }
  return Math.pow((c + 0.055) / 1.055, 2.4);
}

// Formula from WCAG 2.x. (Older versions use 0.03928 instead of 0.04045,
// but for normal 0-255 colors the result is the same.)
export function relativeLuminance(color) {
  const r = channelToLinear(color.r);
  const g = channelToLinear(color.g);
  const b = channelToLinear(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

// The exact ratio, not rounded. We use this one to decide pass/fail,
// because rounding 4.497 up to 4.5 would make a failing color pass.
export function rawContrastRatio(color1, color2) {
  const luminance1 = relativeLuminance(color1);
  const luminance2 = relativeLuminance(color2);

  let lighter = luminance1;
  let darker = luminance2;
  if (luminance2 > luminance1) {
    lighter = luminance2;
    darker = luminance1;
  }

  return (lighter + 0.05) / (darker + 0.05);
}

// Same as above but rounded to 2 decimals, for showing to the user.
export function contrastRatio(color1, color2) {
  const ratio = rawContrastRatio(color1, color2);
  return Math.round(ratio * 100) / 100;
}

// Large text is 18pt (24px), or 14pt (18.66px) if it is bold.
export function isLargeText(fontSizePx, fontWeight) {
  if (fontSizePx >= 24) return true;
  if (fontSizePx >= 18.66 && fontWeight >= 700) return true;
  return false;
}

export function requiredRatio(isLarge) {
  if (isLarge) return 3;
  return 4.5;
}

// { r: 255, g: 0, b: 0 } -> "#ff0000"
export function toHex(color) {
  let hex = '#';
  for (const value of [color.r, color.g, color.b]) {
    let part = Math.round(value).toString(16);
    if (part.length === 1) part = '0' + part;
    hex += part;
  }
  return hex;
}
