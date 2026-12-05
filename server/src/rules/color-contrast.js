import {
  WHITE,
  blend,
  contrastRatio,
  isLargeText,
  parseColor,
  rawContrastRatio,
  requiredRatio,
  toHex,
} from '../utils/contrast.js';

// don't report more than this many issues, so a big page doesn't flood the report
const MAX_ISSUES = 50;

// Known limitation: we find the background by going up through the parent elements.
// If text is moved on top of another element with absolute positioning,
// we might use the wrong background color.

export default {
  id: 'color-contrast',
  name: 'Color contrast',
  wcagCriterion: '1.4.3',
  level: 'AA',
  severity: 'serious',
  description: 'Text needs enough contrast with its background to be readable',
  fix: 'Make the text color darker or the background lighter (or the other way around) until the contrast reaches the required ratio.',
  helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html',

  // options.maxTextElements: on very large pages the scanner only lets us
  // check the first N text elements, to keep the scan under the time limit
  async run(page, options = {}) {
    // Step 1: get the colors and font info for all text elements in one call.
    // We use evaluateHandle so the list of elements stays in the page, and later
    // we only build selectors for the elements that actually fail.
    const limit = options.maxTextElements ?? null;
    const handle = await page.evaluateHandle(collectTextElements, limit);
    const candidates = await handle.evaluate((result) => result.data);

    // Step 2: check each element with the contrast functions
    const problems = [];
    for (const candidate of candidates) {
      const problem = checkCandidate(candidate);
      if (problem !== null) {
        problems.push(problem);
      }
    }

    // Step 3: only keep the first 50 and get their selectors and html
    const shown = problems.slice(0, MAX_ISSUES);
    const indexes = [];
    for (const problem of shown) {
      indexes.push(problem.index);
    }
    const result = await handle.evaluate(describeElements, indexes);
    await handle.dispose();

    const issues = [];
    for (let i = 0; i < shown.length; i++) {
      const problem = shown[i];
      const issue = {
        ruleId: 'color-contrast',
        message: problem.message,
        selector: result.locations[i].selector,
        htmlSnippet: result.locations[i].htmlSnippet,
        details: problem.details,
        fix: problem.fix,
      };
      if (problem.severity) issue.severity = problem.severity;
      if (problem.needsReview) issue.needsReview = true;
      issues.push(issue);
    }

    // Step 4: if there were more than 50, add one issue that says how many were left out
    if (problems.length > MAX_ISSUES) {
      const extra = problems.length - MAX_ISSUES;
      issues.push({
        ruleId: 'color-contrast',
        message: extra + ' more contrast issues were found but not listed',
        selector: 'html',
        htmlSnippet: result.htmlTag,
        severity: 'minor',
      });
    }

    return issues;
  },
};

// Checks one text element. Returns a problem object, or null if the contrast is fine.
function checkCandidate(candidate) {
  const textColor = parseColor(candidate.color);

  // skip colors we can't read (like wide-gamut color()) and fully transparent text
  if (textColor === null || textColor.a === 0) return null;

  const large = isLargeText(candidate.fontSize, candidate.fontWeight);
  const required = requiredRatio(large);

  // we can't know what the image looks like, so a person has to check it
  if (candidate.hasBackgroundImage) {
    return {
      index: candidate.index,
      message: 'Text is over a background image, check contrast manually',
      severity: 'minor',
      needsReview: true,
      fix:
        'Check by eye that the text stays readable over every part of the image. If it does not, add a solid or semi-transparent background behind the text. It needs a contrast of at least ' +
        required +
        ':1.',
      details: {
        foreground: toHex(textColor),
        background: null,
        ratio: null,
        required: required,
        fontSize: candidate.fontSize,
        fontWeight: candidate.fontWeight,
        isLargeText: large,
      },
    };
  }

  // Work out the background: start with white, then paint each background
  // color on top, from the outermost parent down to the element itself.
  let background = WHITE;
  for (let i = candidate.backgrounds.length - 1; i >= 0; i--) {
    const layer = parseColor(candidate.backgrounds[i]);
    if (layer === null) return null;
    background = blend(layer, background);
  }

  // Opacity makes the text lighter. This is a simplification:
  // we only apply the opacity to the text color, not to the background.
  const textWithOpacity = {
    r: textColor.r,
    g: textColor.g,
    b: textColor.b,
    a: textColor.a * candidate.opacity,
  };
  const foreground = blend(textWithOpacity, background);

  if (rawContrastRatio(foreground, background) >= required) return null;

  const ratio = contrastRatio(foreground, background);
  return {
    index: candidate.index,
    message: 'Contrast ratio ' + ratio + ':1 is below the required ' + required + ':1',
    fix: 'Darken the text or lighten the background until the contrast is at least ' + required + ':1.',
    details: {
      foreground: toHex(foreground),
      background: toHex(background),
      ratio: ratio,
      required: required,
      fontSize: candidate.fontSize,
      fontWeight: candidate.fontWeight,
      isLargeText: large,
    },
  };
}

// This function runs inside the browser, so every helper has to be inside it.
// limit: stop after this many text elements (null = no limit)
function collectTextElements(limit) {
  const elements = [];
  const data = [];

  // Trick: a canvas turns any css color into "#rrggbb" (solid) or "rgba(...)" (see-through),
  // so we don't have to handle hsl(), color names and so on ourselves.
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  function normalizeColor(color) {
    ctx.fillStyle = '#000';
    ctx.fillStyle = color;
    return ctx.fillStyle;
  }

  // true if the element has text directly inside it (not only inside its children)
  function hasOwnText(el) {
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent.trim() !== '') {
        return true;
      }
    }
    return false;
  }

  if (!document.body) return { elements: elements, data: data };

  const allElements = document.body.querySelectorAll('*');
  for (const el of allElements) {
    if (limit !== null && data.length >= limit) break;
    if (!hasOwnText(el)) continue;

    // skip text that is not really shown or doesn't need to pass
    if (el.closest('script, style, noscript, template')) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    if (el.closest(':disabled')) continue;
    if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;

    const style = getComputedStyle(el);
    const fontSize = parseFloat(style.fontSize);
    if (!fontSize) continue; // font-size 0

    // opacity of the element multiplied by the opacity of all its parents
    let opacity = 1;
    let node = el;
    while (node) {
      opacity = opacity * Number(getComputedStyle(node).opacity);
      node = node.parentElement;
    }

    // Go up through the parents and save their background colors
    // until we find one that is solid (not see-through).
    const backgrounds = [];
    let hasBackgroundImage = false;
    node = el;
    while (node) {
      const nodeStyle = getComputedStyle(node);
      if (nodeStyle.backgroundImage !== 'none') {
        hasBackgroundImage = true;
        break;
      }

      const backgroundColor = normalizeColor(nodeStyle.backgroundColor);
      backgrounds.push(backgroundColor);

      // solid colors come back from the canvas as "#rrggbb"
      if (backgroundColor.startsWith('#')) break;

      node = node.parentElement;
    }

    data.push({
      index: elements.length,
      color: normalizeColor(style.color),
      backgrounds: backgrounds,
      hasBackgroundImage: hasBackgroundImage,
      opacity: opacity,
      fontSize: fontSize,
      fontWeight: Number(style.fontWeight),
    });
    elements.push(el);
  }

  return { elements: elements, data: data };
}

// This function runs inside the browser too. It builds the selector and html
// snippet for the elements we are going to report.
function describeElements(result, indexes) {
  function nthOfType(node) {
    const siblings = [...(node.parentElement?.children ?? [])].filter((s) => s.localName === node.localName);
    return siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(node) + 1})` : '';
  }

  // Walks up from the element until the path is unique, stopping early at a unique id.
  function selectorFor(el) {
    const parts = [];
    for (let node = el; node && node !== document.documentElement; node = node.parentElement) {
      const idSelector = node.id && `#${CSS.escape(node.id)}`;
      if (idSelector && document.querySelectorAll(idSelector).length === 1) {
        parts.unshift(idSelector);
        break;
      }
      parts.unshift(node.localName + nthOfType(node));
      if (document.querySelectorAll(parts.join(' > ')).length === 1) break;
    }
    return parts.join(' > ');
  }

  const locations = [];
  for (const index of indexes) {
    const el = result.elements[index];
    locations.push({
      selector: selectorFor(el),
      htmlSnippet: el.outerHTML.slice(0, 200),
    });
  }

  // the opening <html> tag, used for the "more issues" message
  let htmlTag = '<html';
  for (const attr of document.documentElement.attributes) {
    htmlTag += ' ' + attr.name + '="' + attr.value + '"';
  }
  htmlTag += '>';

  return { locations: locations, htmlTag: htmlTag.slice(0, 200) };
}
