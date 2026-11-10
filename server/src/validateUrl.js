import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { HttpError } from './errors.js';

const PRIVATE_RANGES = [
  ['0.0.0.0', 8, 'ipv4'],
  ['10.0.0.0', 8, 'ipv4'],
  ['100.64.0.0', 10, 'ipv4'],
  ['127.0.0.0', 8, 'ipv4'],
  ['169.254.0.0', 16, 'ipv4'],
  ['172.16.0.0', 12, 'ipv4'],
  ['192.168.0.0', 16, 'ipv4'],
  ['::', 128, 'ipv6'],
  ['::1', 128, 'ipv6'],
  ['fc00::', 7, 'ipv6'],
  ['fe80::', 10, 'ipv6'],
];

const blockList = new BlockList();
for (const [address, prefix, type] of PRIVATE_RANGES) {
  blockList.addSubnet(address, prefix, type);
}

export function isPrivateIp(ip) {
  const version = isIP(ip);
  if (!version) return false;
  return blockList.check(ip, `ipv${version}`);
}

// strip IPv6 brackets and trailing dot, e.g. "[::1]" -> "::1"
function getHost(url) {
  return url.hostname.replace(/^\[|\]$/g, '').replace(/\.$/, '').toLowerCase();
}

export function validateUrl(input) {
  if (typeof input !== 'string' || !input.trim()) {
    throw new HttpError(400, 'url is required');
  }

  let url;
  try {
    url = new URL(input.trim());
  } catch {
    throw new HttpError(400, 'Invalid URL');
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HttpError(400, 'Only http and https URLs are supported');
  }

  const host = getHost(url);
  if (host === 'localhost' || host.endsWith('.localhost') || isPrivateIp(host)) {
    throw new HttpError(400, 'Local and private addresses are not allowed');
  }

  return url;
}

// a public hostname can still resolve to a private IP
export async function assertPublicHost(url) {
  const host = getHost(url);
  if (isIP(host)) return;

  let addresses;
  try {
    addresses = await lookup(host, { all: true });
  } catch {
    throw new HttpError(400, `Could not resolve ${host}`);
  }

  if (addresses.some(({ address }) => isPrivateIp(address))) {
    throw new HttpError(400, 'Local and private addresses are not allowed');
  }
}
