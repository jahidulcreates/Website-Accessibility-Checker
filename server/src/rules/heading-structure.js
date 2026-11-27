export default {
  id: 'heading-structure',
  name: 'Heading structure',
  wcagCriterion: '1.3.1',
  level: 'A',
  severity: 'moderate',
  description: 'Headings should start at level 1 and not skip levels so the page outline makes sense',
  fix: 'Use one <h1> for the page title, then h2 for sections, h3 inside those and so on, without skipping levels.',
  helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/info-and-relationships.html',

  async run(page) {
    const problems = await page.evaluate(findHeadingProblems);

    const issues = [];
    for (const problem of problems) {
      problem.ruleId = 'heading-structure';
      issues.push(problem);
    }
    return issues;
  },
};

// This function runs inside the browser, so every helper has to be inside it.
function findHeadingProblems() {
  const problems = [];

  function hasText(value) {
    if (value === null || value === undefined) return false;
    return value.trim() !== '';
  }

  function isHidden(el) {
    if (el.closest('[aria-hidden="true"]')) return true;
    if (!el.checkVisibility({ visibilityProperty: true })) return true;
    return false;
  }

  // Returns the heading level (1 to 6), or 0 if the element is not really a heading.
  function getHeadingLevel(el) {
    const role = el.getAttribute('role');

    // normal <h1> to <h6>: the level is the number in the tag name
    if (role === null || role.trim() === '') {
      return Number(el.tagName.charAt(1));
    }

    // something like <h2 role="presentation"> is not a heading anymore
    if (role.trim().toLowerCase() !== 'heading') {
      return 0;
    }

    // role="heading" uses aria-level
    const level = parseInt(el.getAttribute('aria-level'));
    if (isNaN(level) || level < 1) {
      return 0;
    }
    return level;
  }

  function headingHasName(el) {
    if (hasText(el.textContent)) return true;
    if (hasText(el.getAttribute('aria-label'))) return true;

    const labelledby = el.getAttribute('aria-labelledby');
    if (hasText(labelledby)) {
      for (const id of labelledby.trim().split(/\s+/)) {
        const labelElement = document.getElementById(id);
        if (labelElement && hasText(labelElement.textContent)) return true;
      }
    }

    // an image with alt text inside the heading also counts as text
    const images = el.querySelectorAll('img[alt]');
    for (const img of images) {
      if (hasText(img.getAttribute('alt'))) return true;
    }

    return false;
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

  function addProblem(el, message, severity, wcagCriterion, level, fix) {
    const problem = {
      message: message,
      selector: selectorFor(el),
      htmlSnippet: el.outerHTML.slice(0, 200),
    };
    if (severity) problem.severity = severity;
    if (wcagCriterion) problem.wcagCriterion = wcagCriterion;
    if (level) problem.level = level;
    if (fix) problem.fix = fix;
    problems.push(problem);
  }

  // Get all visible headings. querySelectorAll gives them in page order.
  const headings = [];
  const found = document.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading" i][aria-level]');
  for (const el of found) {
    if (isHidden(el)) continue;

    const level = getHeadingLevel(el);
    if (level === 0) continue;

    headings.push({ element: el, level: level });
  }

  // Check the h1s: there should be exactly one
  let h1Count = 0;
  for (const heading of headings) {
    if (heading.level === 1) {
      h1Count++;
      if (h1Count > 1) {
        addProblem(heading.element, 'Page has more than one level 1 heading', 'minor');
      }
    }
  }

  if (h1Count === 0) {
    // build the opening <html> tag for the snippet
    let htmlTag = '<html';
    for (const attr of document.documentElement.attributes) {
      htmlTag += ' ' + attr.name + '="' + attr.value + '"';
    }
    htmlTag += '>';

    problems.push({
      message: 'Page has no level 1 heading',
      selector: 'html',
      htmlSnippet: htmlTag.slice(0, 200),
    });
  }

  // Check skipped levels and empty headings
  for (let i = 0; i < headings.length; i++) {
    const current = headings[i];

    // going down more than one level is a problem (h2 -> h4), going up is fine
    if (i > 0) {
      const previous = headings[i - 1];
      if (current.level > previous.level + 1) {
        addProblem(current.element, 'Heading level skipped from h' + previous.level + ' to h' + current.level);
      }
    }

    // 2.4.6 is a Level AA criterion, not A like the rule itself
    if (!headingHasName(current.element)) {
      addProblem(
        current.element,
        'Heading is empty',
        'serious',
        '2.4.6',
        'AA',
        'Add text to the heading, or remove the element if it is only used for spacing or styling.',
      );
    }
  }

  return problems;
}
