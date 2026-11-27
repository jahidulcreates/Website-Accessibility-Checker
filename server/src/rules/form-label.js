export default {
  id: 'form-label',
  name: 'Form field labels',
  wcagCriterion: '4.1.2',
  level: 'A',
  severity: 'critical',
  description: 'Form fields need a label so screen reader users know what to enter',
  fix: 'Add a visible <label> and connect it to the field with for and id, or give the field an aria-label if a visible label is not possible.',
  helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/name-role-value.html',

  async run(page) {
    const problems = await page.evaluate(findLabelProblems);

    const issues = [];
    for (const problem of problems) {
      problem.ruleId = 'form-label';
      issues.push(problem);
    }
    return issues;
  },
};

// This function runs inside the browser, so every helper has to be inside it.
function findLabelProblems() {
  // these input types are buttons or hidden, so they don't need a label
  const skipTypes = ['hidden', 'submit', 'reset', 'button', 'image'];
  const problems = [];

  function hasText(value) {
    if (value === null || value === undefined) return false;
    return value.trim() !== '';
  }

  // Gets the text of a label, but without the text of a field inside it.
  // Example: <label><select><option>One</option></select></label> should count as empty.
  function getLabelText(label) {
    const copy = label.cloneNode(true);
    const fieldsInside = copy.querySelectorAll('select, textarea');
    for (const field of fieldsInside) {
      field.remove();
    }
    return copy.textContent;
  }

  function isHidden(el) {
    if (el.closest('[aria-hidden="true"]')) return true;
    if (!el.checkVisibility({ visibilityProperty: true })) return true;
    return false;
  }

  // returns the ids written in aria-labelledby (it can have more than one)
  function getLabelledbyIds(el) {
    const value = el.getAttribute('aria-labelledby');
    if (!hasText(value)) return [];
    return value.trim().split(/\s+/);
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

  function hasLabel(el) {
    // el.labels has both <label for="id"> and a <label> wrapped around the field
    if (el.labels) {
      for (const label of el.labels) {
        if (hasText(getLabelText(label))) return true;
      }
    }

    if (hasText(el.getAttribute('aria-label'))) return true;

    for (const id of getLabelledbyIds(el)) {
      const labelElement = document.getElementById(id);
      if (labelElement && hasText(labelElement.textContent)) return true;
    }

    if (hasText(el.getAttribute('title'))) return true;

    return false;
  }

  const fields = document.querySelectorAll('input, select, textarea');

  for (const field of fields) {
    if (field.tagName === 'INPUT' && skipTypes.includes(field.type)) continue;
    if (isHidden(field)) continue;

    // if aria-labelledby points to an id that doesn't exist, the label is broken
    let missingId = false;
    for (const id of getLabelledbyIds(field)) {
      if (!document.getElementById(id)) {
        missingId = true;
      }
    }
    if (missingId) {
      addProblem(field, 'aria-labelledby references a missing element');
      continue;
    }

    if (hasLabel(field)) continue;

    if (hasText(field.getAttribute('placeholder'))) {
      addProblem(
        field,
        'Placeholder is used instead of a label',
        'serious',
        '3.3.2',
        'Add a visible <label> for this field. The placeholder disappears as soon as someone starts typing, so it can not replace a label.',
      );
    } else {
      addProblem(field, 'Form field has no label');
    }
  }

  return problems;
}
