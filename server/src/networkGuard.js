import { lookup } from 'node:dns/promises';
import http from 'node:http';
import net from 'node:net';
import { isPrivateIp } from './validateUrl.js';

// A small HTTP proxy that every request from the scan browser goes through.
// validateUrl only checks the URL the user typed. The page can still redirect
// to a private address, or load images, scripts and fetch() calls from one.
// page.route can't stop that because it doesn't see redirects, so the check
// happens here, on every connection the browser opens.
//
// The proxy resolves the host itself and connects to the address it checked,
// so a domain can't pass the check and then resolve to 127.0.0.1 (DNS rebinding).

const defaultIsAllowed = (ip) => !isPrivateIp(ip);

function stripBrackets(host) {
  return host.replace(/^\[|\]$/g, '');
}

// How long one address may take to connect before the next one is tried.
const CONNECT_ATTEMPT_MS = 5000;

// IPv4 first. Many hosts (Render too) have no outbound IPv6, and DNS often
// lists the IPv6 address first, so connecting only to that one fails.
export function orderAddresses(addresses) {
  return [...addresses].sort((a, b) => net.isIPv6(a) - net.isIPv6(b));
}

// Opens a TCP connection to the first address that answers, in order.
// Rejects with the last error when none do.
export async function connectToAny(addresses, port, attemptMs = CONNECT_ATTEMPT_MS) {
  let lastError = new Error('No addresses');
  for (const address of addresses) {
    try {
      return await new Promise((resolve, reject) => {
        const socket = net.connect(port, address);
        socket.setTimeout(attemptMs, () => socket.destroy(new Error(`Timed out connecting to ${address}`)));
        socket.once('error', reject);
        socket.once('connect', () => {
          socket.setTimeout(0);
          socket.removeListener('error', reject);
          resolve(socket);
        });
      });
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

// Returns { addresses } to connect to (IPv4 first), { blocked: true } for a private host,
// or { failed: true } when the name can't be looked up.
// Same rule as assertPublicHost: blocked if any address is private.
async function resolveHost(host, port, isAllowed) {
  host = stripBrackets(host);
  let addresses;
  if (net.isIP(host)) {
    addresses = [{ address: host }];
  } else {
    try {
      addresses = await lookup(host, { all: true });
    } catch {
      return { failed: true };
    }
  }
  if (!addresses.length) return { failed: true };
  if (addresses.some(({ address }) => !isAllowed(address, port))) return { blocked: true };
  return { addresses: orderAddresses(addresses.map(({ address }) => address)) };
}

// Plain http: the browser sends the full URL, we forward it to the checked address.
async function handleHttp(req, res, isAllowed) {
  req.on('error', () => {});
  res.on('error', () => {});

  let target;
  try {
    target = new URL(req.url);
  } catch {
    return res.writeHead(400).end();
  }
  if (target.protocol !== 'http:') return res.writeHead(400).end();

  const port = Number(target.port) || 80;
  const { addresses, blocked } = await resolveHost(target.hostname, port, isAllowed);
  if (blocked) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Blocked: local and private addresses are not allowed');
  }
  // the browser should see a connection error, not an error page from us
  if (!addresses) return req.socket.destroy();

  let socket;
  try {
    socket = await connectToAny(addresses, port);
  } catch {
    return req.socket.destroy();
  }

  const headers = { ...req.headers };
  delete headers['proxy-connection'];
  delete headers['proxy-authorization'];

  const upstream = http.request(
    {
      method: req.method,
      path: target.pathname + target.search,
      headers,
      setHost: false,
      // use the connection to the checked address that was just opened
      createConnection: () => socket,
    },
    (upstreamRes) => {
      res.writeHead(upstreamRes.statusCode, upstreamRes.statusMessage, upstreamRes.rawHeaders);
      upstreamRes.pipe(res);
    },
  );
  // site down or refusing: close the connection so the browser reports a
  // connection error, instead of a 502 page that looks like it came from the site
  upstream.on('error', () => {
    if (res.headersSent) res.end();
    else req.socket.destroy();
  });
  req.pipe(upstream);
}

// https (and websockets): the browser asks for a tunnel with CONNECT host:port.
// We only see the host, which is all we need, and pass the encrypted bytes through.
async function handleConnect(req, socket, head, isAllowed) {
  socket.on('error', () => {});

  let target;
  try {
    target = new URL('http://' + req.url);
  } catch {
    return socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
  }

  const port = Number(target.port) || 443;
  const { addresses, blocked } = await resolveHost(target.hostname, port, isAllowed);
  if (blocked) return socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
  if (!addresses) return socket.destroy();

  let upstream;
  try {
    upstream = await connectToAny(addresses, port);
  } catch {
    return socket.destroy();
  }
  // the browser gave up while we were connecting
  if (socket.destroyed) return upstream.destroy();

  upstream.on('error', () => socket.destroy());
  socket.on('close', () => upstream.destroy());
  socket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
  if (head.length) upstream.write(head);
  upstream.pipe(socket);
  socket.pipe(upstream);
}

// isAllowed(ip, port) can be swapped in tests, which have to use local servers.
export async function startNetworkGuard({ isAllowed = defaultIsAllowed } = {}) {
  const server = http.createServer((req, res) => handleHttp(req, res, isAllowed));
  server.on('connect', (req, socket, head) => handleConnect(req, socket, head, isAllowed));
  server.on('clientError', (err, socket) => socket.destroy());

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));

  return {
    url: `http://127.0.0.1:${server.address().port}`,

    // used by the scanner to explain why a page could not be loaded.
    // A host that can't be looked up isn't private, the connection just fails.
    async isAllowedUrl(url) {
      let parsed;
      try {
        parsed = new URL(url);
      } catch {
        return false;
      }
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return true;
      const port = Number(parsed.port) || (parsed.protocol === 'https:' ? 443 : 80);
      return !(await resolveHost(parsed.hostname, port, isAllowed)).blocked;
    },

    close() {
      server.closeAllConnections();
      return new Promise((resolve) => server.close(resolve));
    },
  };
}
