import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { closeBrowser, launchBrowser } from '../src/browser.js';
import { sampleReport } from './fixtures/sampleReport.js';

let app;

beforeAll(async () => {
  await launchBrowser();
  app = createApp();
}, 30000);

afterAll(async () => {
  await closeBrowser();
});

// supertest gives no body for binary types unless we collect it ourselves
function binaryParser(res, callback) {
  const chunks = [];
  res.on('data', (chunk) => chunks.push(chunk));
  res.on('end', () => callback(null, Buffer.concat(chunks)));
}

describe('POST /api/export/csv', () => {
  it('returns text/csv with the right filename', async () => {
    const res = await request(app).post('/api/export/csv').send(sampleReport());

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('text/csv; charset=utf-8');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="accessibility-report-example.com-2026-11-10.csv"',
    );
    expect(res.text.trimEnd().split('\r\n')).toHaveLength(3);
  });
});

describe('POST /api/export/pdf', () => {
  it('returns a PDF file', async () => {
    const res = await request(app).post('/api/export/pdf').send(sampleReport()).buffer(true).parse(binaryParser);

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe(
      'attachment; filename="accessibility-report-example.com-2026-11-10.pdf"',
    );
    expect(res.body.subarray(0, 4).toString()).toBe('%PDF');
  }, 30000);
});

describe('export validation', () => {
  it('returns 400 when the body is not a report', async () => {
    const res = await request(app).post('/api/export/csv').send({ hello: 'world' });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid report: missing or invalid url, rules, summary');
  });

  it('returns 400 for the PDF route too', async () => {
    const report = sampleReport();
    delete report.summary;
    const res = await request(app).post('/api/export/pdf').send(report);

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Invalid report: missing or invalid summary');
  });

  it('returns 413 when the report has more than 1000 issues', async () => {
    const report = sampleReport();
    report.issues = Array.from({ length: 1001 }, () => ({ ...report.issues[0] }));
    const res = await request(app).post('/api/export/csv').send(report);

    expect(res.status).toBe(413);
    expect(res.body.error).toBe('Report has 1001 issues, the export limit is 1000');
  });

  it('accepts a body bigger than the 10 KB scan limit', async () => {
    const report = sampleReport();
    report.issues = Array.from({ length: 500 }, () => ({ ...report.issues[0] }));
    const res = await request(app).post('/api/export/csv').send(report);

    expect(res.status).toBe(200);
  });

  it('returns 413 when the body is over 2 MB', async () => {
    const report = sampleReport();
    report.pageTitle = 'x'.repeat(2.1 * 1024 * 1024);
    const res = await request(app).post('/api/export/csv').send(report);

    expect(res.status).toBe(413);
    expect(res.body.error).toBe('Request body is too large, the limit is 2 MB');
  });
});
