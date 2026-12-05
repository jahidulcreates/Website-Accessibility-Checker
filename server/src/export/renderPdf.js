import { getBrowser } from '../browser.js';
import { getTimeouts } from '../config.js';

const FOOTER = `
<div style="width: 100%; font-size: 9px; font-family: Arial, sans-serif; text-align: center; color: #333;">
  Page <span class="pageNumber"></span> of <span class="totalPages"></span>
</div>`;

// Prints the report HTML to an A4 PDF with the shared browser.
// The HTML contains snippets from other sites, so scripts are off and
// every network request from the page is blocked.
export async function renderPdf(html) {
  const browser = await getBrowser();
  const context = await browser.newContext({ javaScriptEnabled: false });

  try {
    const page = await context.newPage();
    page.setDefaultTimeout(getTimeouts().pdfMs);
    await page.route('**/*', (route) => route.abort());
    await page.setContent(html, { waitUntil: 'load' });

    return await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' },
      displayHeaderFooter: true,
      headerTemplate: '<span></span>',
      footerTemplate: FOOTER,
    });
  } finally {
    await context.close();
  }
}
