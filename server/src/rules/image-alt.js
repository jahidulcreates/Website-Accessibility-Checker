export default {
  id: 'image-alt',
  name: 'Image text alternatives',
  wcagCriterion: '1.1.1',
  level: 'A',
  severity: 'critical',
  description: 'Images need alt text or an accessible name so screen reader users know what they show',
  fix: 'Add alt text that describes what the image shows or what it does. If the image is only decoration, use alt="" so screen readers skip it.',
  helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/non-text-content.html',

  async run(page) {
    const problems = await page.evaluate(findImageProblems);
    return problems.map((problem) => ({ ruleId: 'image-alt', ...problem }));
  },
};

// Runs inside the browser, so all helpers have to live inside this function.
function findImageProblems() {
  const FILE_NAME = /\.(jpe?g|png|gif|webp|svg)$/i;
  const GENERIC_WORDS = new Set(['image', 'img', 'photo', 'picture', 'graphic', 'icon']);
  const problems = [];

  const hasText = (value) => Boolean(value?.trim());

  function hasAriaName(el) {
    if (hasText(el.getAttribute('aria-label'))) return true;
    const ids = el.getAttribute('aria-labelledby')?.split(/\s+/) ?? [];
    return ids.some((id) => hasText(document.getElementById(id)?.textContent));
  }

  function isIgnored(el, renderedEl = el) {
    if (el.closest('[aria-hidden="true"]')) return true;
    const role = el.getAttribute('role')?.trim().toLowerCase();
    if (role === 'presentation' || role === 'none') return true;
    return !renderedEl.checkVisibility({ visibilityProperty: true });
  }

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

  function report(el, message, severity, fix) {
    problems.push({
      message,
      selector: selectorFor(el),
      htmlSnippet: el.outerHTML.slice(0, 200),
      ...(severity && { severity }),
      ...(fix && { fix }),
    });
  }

  for (const img of document.querySelectorAll('img')) {
    if (isIgnored(img)) continue;
    const alt = img.getAttribute('alt')?.trim();

    if (alt === undefined) {
      if (!hasAriaName(img)) report(img, 'Image has no alt attribute');
    } else if (FILE_NAME.test(alt) || GENERIC_WORDS.has(alt.toLowerCase())) {
      report(
        img,
        `Alt text "${alt}" is probably not descriptive`,
        'minor',
        'Replace the alt text with a short description of what the image shows, for example "Dog catching a frisbee" instead of "photo" or a file name.',
      );
    }
  }

  // Image buttons and map areas are controls, so an empty alt is a failure here.
  for (const input of document.querySelectorAll('input[type="image" i]')) {
    if (isIgnored(input)) continue;
    if (!hasText(input.getAttribute('alt')) && !hasAriaName(input)) {
      report(input, 'Image button has no alt text');
    }
  }

  for (const area of document.querySelectorAll('map area[href]')) {
    const mapName = area.closest('map').name;
    const img = [...document.querySelectorAll('img[usemap]')].find((i) => i.getAttribute('usemap') === `#${mapName}`);
    // <area> has no box of its own, so visibility comes from the image using the map
    if (!img || isIgnored(area, img)) continue;
    if (!hasText(area.getAttribute('alt'))) report(area, 'Image map area has no alt text');
  }

  for (const el of document.querySelectorAll('[role="img" i]:not(img)')) {
    if (isIgnored(el)) continue;
    const isSvg = el.localName === 'svg';
    const svgTitle = isSvg ? el.querySelector(':scope > title')?.textContent : null;
    if (!hasAriaName(el) && !hasText(svgTitle)) {
      report(el, isSvg ? 'SVG image has no accessible name' : 'Element with role="img" has no accessible name');
    }
  }

  return problems;
}
