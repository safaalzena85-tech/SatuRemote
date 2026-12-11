'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { config } = require('./src/config');
const store = require('./src/store');
const api = require('./src/api');
const { lanAddresses, isPrivateAddress, sendError } = require('./src/util');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2'
};

function securityHeaders(res) {
  res.setHeader(
    'Content-Security-Policy',
    [
      "default-src 'self'",
      "img-src 'self' data:",
      "style-src 'self'",
      "script-src 'self'",
      "connect-src 'self'",
      "manifest-src 'self'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'"
    ].join('; ')
  );
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
}

function serveStatic(req, res, pathname) {
  const safePath = path.normalize(pathname).replace(/^([/\\])+/, '');
  let filePath = path.join(config.publicDir, safePath);
  const relative = path.relative(config.publicDir, filePath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    return sendError(res, 403, 'Akses ditolak');
  }

  if (!path.extname(filePath) || !fs.existsSync(filePath)) {
    const fallback = path.join(config.publicDir, 'index.html');
    if (!fs.existsSync(fallback)) return sendError(res, 404, 'Aplikasi belum lengkap');
    filePath = fallback;
  }

  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return sendError(res, 404, 'File tidak ditemukan');
  }
  if (!stat.isFile()) return sendError(res, 404, 'File tidak ditemukan');

  const ext = path.extname(filePath).toLowerCase();
  securityHeaders(res);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': ext === '.png' ? 'public, max-age=86400' : 'no-cache'
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    return sendError(res, 400, 'Permintaan tidak valid');
  }

  const remote = req.socket.remoteAddress;
  const forwarded = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['x-real-ip'];
  if (config.lanOnly && (forwarded || !isPrivateAddress(remote))) {
    return sendError(res, 403, 'Akses hanya dari jaringan lokal. Set ALLOW_REMOTE=1 bila perlu.');
  }

  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
    try {
      await api.handle(req, res, url);
    } catch (err) {
      console.error('[api]', err);
      if (!res.headersSent) {
        sendError(res, err.status || 500, err.message || 'Kesalahan server');
      } else {
        res.end();
      }
    }
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return sendError(res, 405, 'Metode tidak didukung');
  }

  serveStatic(req, res, url.pathname === '/' ? '/index.html' : url.pathname);
});

server.requestTimeout = 0;
server.headersTimeout = 60 * 1000;
server.keepAliveTimeout = 65 * 1000;

store.load();

server.listen(config.port, config.host, () => {
  const lines = [
    '',
    `  ${config.appName} v${config.version} siap dipakai`,
    `  Lokal    : http://localhost:${config.port}`,
    ...lanAddresses().map((entry) => `  Jaringan : http://${entry.address}:${config.port}`),
    '',
    '  Buka alamat Jaringan dari HP, lalu "Tambahkan ke Layar Utama".',
    `  Data     : ${config.devicesFile}`,
    '  Tekan Ctrl+C untuk berhenti.',
    ''
  ];
  console.log(lines.join('\n'));
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${config.port} sudah dipakai. Jalankan dengan port lain:\n  set PORT=4101 && node server.js\n`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

function shutdown() {
  console.log('\nMenutup SatuRemote...');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('unhandledRejection', (err) => {
  console.error('[unhandled]', err);
});
