export default {
  id: 'link-text',
  name: 'Link text',
  wcagCriterion: '2.4.4',
  level: 'A',
  severity: 'moderate',
  description: 'Links need text that says where they go, so they make sense when read on their own',
  fix: 'Write link text that says where the link goes, like "Read more about pricing" instead of "Read more". If the visible text has to stay short, add an aria-label with the full description.',
  helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/link-purpose-in-context.html',

  async run(page) {
    const problems = await page.evaluate(findLinkProblems);

    const issues = [];
    for (const problem of problems) {
      problem.ruleId = 'link-text';
      issues.push(problem);
    }
    return issues;
  },
};

// This function runs inside the browser, so every helper has to be inside it.
function findLinkProblems() {
  // link texts that don't say anything about where the link goes
  const VAGUE_TEXTS = ['click here', 'here', 'click', 'read more', 'more', 'learn more', 'link', 'this', 'go', 'details'];
  const problems = [];

  function hasText(value) {
    if (value === null || value === undefined) return false;
    return value.trim() !== '';
  }

  // collapses spaces and new lines into one space
  function cleanText(value) {
    return value.replace(/\s+/g, ' ').trim();
  }

  // lower case, no punctuation, single spaces: "Read  more." -> "read more"
  function normalize(value) {
    return value
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function isHidden(el) {
    if (el.closest('[aria-hidden="true"]')) return true;
    if (!el.checkVisibility({ visibilityProperty: true })) return true;
    return false;
  }

  // The text a screen reader reads from inside an element: text nodes,
  // plus the alt text of images. Hidden parts are skipped.
  function getContentText(el) {
    let text = '';
    for (const node of el.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        text += node.textContent;
        continue;
      }
      if (node.nodeType !== Node.ELEMENT_NODE) continue;
      if (node.getAttribute('aria-hidden') === 'true') continue;
      if (['script', 'style', 'noscript', 'template'].includes(node.localName)) continue;
      if (!node.checkVisibility({ visibilityProperty: true })) continue;

      if (hasText(node.getAttribute('aria-label'))) {
        text += ' ' + node.getAttribute('aria-label') + ' ';
      } else if (node.localName === 'img' || node.localName === 'area') {
        text += ' ' + (node.getAttribute('alt') || '') + ' ';
      } else if (node.localName === 'svg') {
        const title = node.querySelector(':scope > title');
        text += ' ' + (title ? title.textContent : '') + ' ';
      } else {
        text += ' ' + getContentText(node) + ' ';
      }
    }
    return text;
  }

  // Works out the accessible name in the same order as browsers do:
  // aria-labelledby, aria-label, the content, then title.
  function getAccessibleName(link) {
    const labelledby = link.getAttribute('aria-labelledby');
    if (hasText(labelledby)) {
      let text = '';
      for (const id of labelledby.trim().split(/\s+/)) {
        const labelElement = document.getElementById(id);
        if (labelElement) {
          text += ' ' + (labelElement.getAttribute('aria-label') || getContentText(labelElement));
        }
      }
      if (hasText(text)) return cleanText(text);
    }

    if (hasText(link.getAttribute('aria-label'))) return cleanText(link.getAttribute('aria-label'));

    const content = getContentText(link);
    if (hasText(content)) return cleanText(content);

    if (hasText(link.getAttribute('title'))) return cleanText(link.getAttribute('title'));

    return '';
  }

  // an <a href> with another role (like role="button") is not a link anymore
  function isLink(el) {
    const role = el.getAttribute('role');
    if (role === null || role.trim() === '') return el.localName === 'a';
    return role.trim().toLowerCase() === 'link';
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

  function addProblem(el, message, severity, wcagCriterion, fix) {
    const problem = {
      message: message,
      selector: selectorFor(el),
      htmlSnippet: el.outerHTML.slice(0, 200),
    };
    if (severity) problem.severity = severity;
    if (wcagCriterion) problem.wcagCriterion = wcagCriterion;
    if (fix) problem.fix = fix;
    problems.push(problem);
  }

  const links = document.querySelectorAll('a[href], [role="link" i]');

  for (const link of links) {
    if (!isLink(link)) continue;
    if (isHidden(link)) continue;

    const name = getAccessibleName(link);

    if (name === '') {
      addProblem(
        link,
        'Link has no text',
        'serious',
        '4.1.2',
        'Add text inside the link. For an icon link, add an aria-label that says where the link goes, or alt text to the image inside it.',
      );
      continue;
    }

    if (VAGUE_TEXTS.includes(normalize(name))) {
      addProblem(link, 'Link text "' + name + '" doesn\'t describe where it goes');
    }
  }

  return problems;
}
