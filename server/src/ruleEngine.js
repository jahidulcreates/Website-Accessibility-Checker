import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const RULES_DIR = fileURLToPath(new URL('./rules/', import.meta.url));
const LEVELS = ['A', 'AA'];
const SEVERITIES = ['critical', 'serious', 'moderate', 'minor'];

function checkRule(rule, file) {
  const missing = ['id', 'name', 'wcagCriterion', 'description', 'fix', 'helpUrl'].filter((key) => !rule?.[key]);
  if (missing.length) throw new Error(`${file}: missing ${missing.join(', ')}`);
  if (!LEVELS.includes(rule.level)) throw new Error(`${file}: level must be A or AA`);
  if (!SEVERITIES.includes(rule.severity)) throw new Error(`${file}: invalid severity "${rule.severity}"`);
  if (typeof rule.run !== 'function') throw new Error(`${file}: run() is missing`);
}

export async function loadRules(dir = RULES_DIR) {
  const files = (await readdir(dir)).filter((f) => f.endsWith('.js')).sort();
  const rules = [];
  for (const file of files) {
    const { default: rule } = await import(pathToFileURL(path.join(dir, file)).href);
    checkRule(rule, file);
    rules.push(rule);
  }
  return rules;
}

let rulesPromise;
export function getRules() {
  rulesPromise ??= loadRules();
  return rulesPromise;
}

// options are passed to every rule, e.g. { maxTextElements } for large pages
export async function runRules(page, rules, options = {}) {
  const issues = [];
  const ruleErrors = [];

  for (const rule of rules) {
    const { id, wcagCriterion, level, severity } = rule;
    try {
      const found = await rule.run(page, options);
      issues.push(
        ...found.map((issue) => ({
          ...issue,
          ruleId: id,
          wcagCriterion: issue.wcagCriterion ?? wcagCriterion,
          level: issue.level ?? level,
          severity: issue.severity ?? severity,
        })),
      );
    } catch (err) {
      // one broken rule shouldn't fail the whole scan
      ruleErrors.push({ ruleId: id, message: err.message });
    }
  }

  return { issues, ruleErrors };
}
