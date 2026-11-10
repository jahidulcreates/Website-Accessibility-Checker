import { describe, expect, it } from 'vitest';
import { validateUrl } from '../src/validateUrl.js';

const rejects = (input) => expect(() => validateUrl(input)).toThrow(expect.objectContaining({ status: 400 }));

describe('validateUrl', () => {
  it('accepts public http/https URLs', () => {
    expect(validateUrl('https://example.com/page?x=1').href).toBe('https://example.com/page?x=1');
    expect(validateUrl('http://8.8.8.8').hostname).toBe('8.8.8.8');
  });

  it('rejects empty or malformed input', () => {
    rejects(undefined);
    rejects('');
    rejects('not a url');
  });

  it('rejects other protocols', () => {
    rejects('ftp://example.com');
    rejects('file:///etc/passwd');
    rejects('javascript:alert(1)');
  });

  it('rejects localhost', () => {
    rejects('http://localhost:3000');
    rejects('http://LOCALHOST.');
    rejects('http://app.localhost');
    rejects('http://127.0.0.1');
    rejects('http://[::1]/');
  });

  it('rejects private IPs', () => {
    rejects('http://10.0.0.5');
    rejects('http://172.16.0.1');
    rejects('http://192.168.1.1');
    rejects('http://169.254.169.254/latest/meta-data');
    rejects('http://[::ffff:192.168.1.1]');
    rejects('http://[fd00::1]');
  });
});
