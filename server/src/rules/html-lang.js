export default {
  id: 'html-lang',
  name: 'Page language',
  wcagCriterion: '3.1.1',
  level: 'A',
  severity: 'serious',
  description: 'The <html> element must have a non-empty lang attribute',
  fix: 'Add a lang attribute to the <html> element with the main language of the page, for example lang="en".',
  helpUrl: 'https://www.w3.org/WAI/WCAG22/Understanding/language-of-page.html',

  async run(page) {
    const { lang, tag } = await page.$eval('html', (el) => ({
      lang: el.getAttribute('lang'),
      tag: `<html${[...el.attributes].map((a) => ` ${a.name}="${a.value}"`).join('')}>`,
    }));

    if (lang?.trim()) return [];

    return [
      {
        ruleId: 'html-lang',
        message: lang === null ? '<html> is missing a lang attribute' : '<html> has an empty lang attribute',
        selector: 'html',
        htmlSnippet: tag,
      },
    ];
  },
};
