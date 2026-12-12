'use strict';

const http = require('node:http');
const https = require('node:https');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const { config } = require('./src/config');
const store = require('./src/store');
const api = require('./src/api');
const { lanAddresses, isPrivateAddress, sendError } = require('./src/util');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.crt': 'application/x-x509-ca-cert',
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

function isAllowed(req) {
  const remote = req.socket.remoteAddress;
  const forwarded = req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['x-real-ip'];
  if (!config.lanOnly) return true;
  return !forwarded && isPrivateAddress(remote);
}

function hostOf(req) {
  return String(req.headers.host || 'localhost').replace(/:\d+$/, '');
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

function serveCa(req, res) {
  if (!fs.existsSync(config.caFile)) return sendError(res, 404, 'Sertifikat belum dibuat');
  securityHeaders(res);
  const body = fs.readFileSync(config.caFile);
  res.writeHead(200, {
    'Content-Type': 'application/x-x509-ca-cert',
    'Content-Disposition': 'attachment; filename="saturemote-ca.crt"',
    'Content-Length': body.length,
    'Cache-Control': 'no-store'
  });
  if (req.method === 'HEAD') return res.end();
  res.end(body);
}

function serveInstallPage(req, res) {
  const host = hostOf(req);
  const secureUrl = `https://${host}:${config.port}/`;
  const caVersion = fs.existsSync(config.caFile) ? Math.floor(fs.statSync(config.caFile).mtimeMs) : 0;
  const caPath = `/ca.crt?v=${caVersion}`;
  const caUrl = `http://${host}:${config.port}${caPath}`;
  const active = config.httpsActive;

  securityHeaders(res);
  const html = `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Pasang SatuRemote di HP</title>
<link rel="stylesheet" href="/css/styles.css">
<link rel="stylesheet" href="/css/pasang.css">
</head>
<body>
<main class="shell pasang-page">
  <div class="card">
    <p class="eyebrow">SatuRemote</p>
    <h1>Pasang di HP</h1>
    ${
      active
        ? `<p class="muted small">Ikuti langkah berikut <strong>sekali saja</strong>. Setelah sertifikat dipercaya, Chrome menampilkan tombol <strong>Instal aplikasi</strong>.</p>
    <ol class="pasang-steps">
      <li>
        <strong>Unduh sertifikat CA</strong>
        <p class="muted small">Berkas akan tersimpan di folder <strong>Download</strong> dengan nama <code>saturemote-ca.crt</code>.</p>
        <p><a class="btn primary" href="${caPath}">Unduh sertifikat CA</a></p>
      </li>
      <li>
        <strong>Instal sebagai sertifikat CA</strong>
        <p class="muted small">Di Setelan HP, cari <strong>Instal sertifikat</strong> / <strong>Install certificate</strong>, lalu pilih <strong>Sertifikat CA</strong> / <strong>CA certificate</strong>. Jangan pilih &ldquo;VPN and app user certificate&rdquo;.</p>
        <p><a class="btn" href="intent:#Intent;action=android.settings.SECURITY_SETTINGS;end">Coba buka Setelan Keamanan</a></p>
        <details class="pasang-brand"><summary>Android / Pixel</summary><p>Setelan &rarr; Keamanan &amp; privasi &rarr; Setelan keamanan lainnya &rarr; Enkripsi &amp; kredensial &rarr; Instal sertifikat &rarr; <strong>Sertifikat CA</strong> &rarr; Instal tetap.</p></details>
        <details class="pasang-brand"><summary>Samsung</summary><p>Setelan &rarr; Biometrik dan keamanan &rarr; Setelan keamanan lainnya &rarr; Instal dari penyimpanan perangkat &rarr; <strong>Sertifikat CA</strong> &rarr; Instal tetap.</p></details>
        <details class="pasang-brand"><summary>Xiaomi / Redmi</summary><p>Setelan &rarr; Sandi &amp; keamanan &rarr; Privasi &rarr; Izin khusus &rarr; Instal sertifikat &rarr; <strong>Sertifikat CA</strong>.</p></details>
        <details class="pasang-brand"><summary>Oppo / Realme / vivo</summary><p>Setelan &rarr; Keamanan/Privasi &rarr; Keamanan sistem &rarr; Enkripsi &amp; kredensial &rarr; Instal sertifikat &rarr; <strong>Sertifikat CA</strong>.</p></details>
        <p class="muted tiny">Jika diminta PIN/pola, masukkan. Android mewajibkan kunci layar untuk memasang sertifikat CA.</p>
      </li>
      <li>
        <strong>Buka aplikasi versi aman</strong>
        <p class="muted small">Tutup Chrome (atau restart HP), lalu buka <a href="${secureUrl}">${secureUrl}</a>. Peringatan sertifikat seharusnya sudah hilang.</p>
        <p class="muted small">Cek di Setelan &rarr; Keamanan &rarr; <strong>Trusted credentials</strong> &rarr; tab <strong>User</strong> &rarr; <strong>SatuRemote Local CA</strong>.</p>
        <p><a class="btn primary" href="${secureUrl}">Lanjut ke aplikasi</a></p>
      </li>
    </ol>
    <p class="muted small">Terakhir, di Chrome buka menu &#8942; &rarr; <strong>Instal aplikasi</strong>.</p>`
        : `<p class="muted small">Mode aman belum aktif. Jalankan perintah berikut di komputer, lalu muat ulang halaman ini:</p>
    <div class="hub-address"><code>node tools/make-cert.js</code></div>
    <p class="muted small">Setelah sertifikat dibuat, jalankan ulang hub (<code>node server.js</code>).</p>`
    }
    <p class="muted tiny">Membuka <a href="${caUrl}">${caUrl}</a> langsung juga bisa dipakai untuk mengunduh sertifikat.</p>
  </div>
</main>
</body>
</html>`;
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
  if (req.method === 'HEAD') return res.end();
  res.end(html);
}

const LOG_PATHS = new Set(['/', '/pasang', '/ca.crt', '/manifest.webmanifest', '/sw.js', '/api/health']);

function logRequest(req, url) {
  if (!LOG_PATHS.has(url.pathname)) return;
  const secure = req.socket.encrypted ? 'https' : 'http';
  const ua = String(req.headers['user-agent'] || '').slice(0, 70);
  console.log(
    `[req] ${new Date().toISOString()} ${req.method} ${secure} host=${req.headers.host || '-'} path=${url.pathname} ip=${req.socket.remoteAddress} ua=${ua}`
  );
}

async function handleApp(req, res) {
  let url;
  try {
    url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    return sendError(res, 400, 'Permintaan tidak valid');
  }
  logRequest(req, url);

  if (!isAllowed(req)) {
    return sendError(res, 403, 'Akses hanya dari jaringan lokal. Set ALLOW_REMOTE=1 bila perlu.');
  }

  if (url.pathname === '/ca.crt' && (req.method === 'GET' || req.method === 'HEAD')) {
    return serveCa(req, res);
  }

  if (url.pathname === '/pasang' && (req.method === 'GET' || req.method === 'HEAD')) {
    return serveInstallPage(req, res);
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
}

store.load();

const certsPresent = fs.existsSync(config.certFile) && fs.existsSync(config.certKeyFile);
if (config.useHttps === true && !certsPresent) {
  console.error('\nMode HTTPS dipaksa, tetapi sertifikat belum ada. Jalankan: node tools/make-cert.js\n');
  process.exit(1);
}
const haveCerts = config.httpsActive;

function tune(server) {
  server.requestTimeout = 0;
  server.headersTimeout = 60 * 1000;
  server.keepAliveTimeout = 65 * 1000;
}

const httpServer = http.createServer(handleApp);
tune(httpServer);

const httpsServer = haveCerts
  ? https.createServer(
      { cert: fs.readFileSync(config.certFile), key: fs.readFileSync(config.certKeyFile) },
      handleApp
    )
  : null;
if (httpsServer) {
  tune(httpsServer);
  httpsServer.on('tlsClientError', (err, socket) => {
    console.log(`[tls] ${new Date().toISOString()} error=${err.code || err.message} ip=${socket.remoteAddress}`);
  });
  httpsServer.on('secureConnection', (socket) => {
    console.log(`[tls] ${new Date().toISOString()} ok ip=${socket.remoteAddress}`);
  });
}

// Satu port melayani HTTP dan HTTPS: byte pertama TLS (0x16) diarahkan ke
// server HTTPS, sisanya ke HTTP. Dengan begitu alamat lama tetap jalan dan
// mode aman untuk memasang PWA tersedia di alamat yang sama.
const listener = net.createServer({ pauseOnConnect: true }, (socket) => {
  socket.on('error', () => {});
  socket.once('readable', () => {
    const first = socket.read(1);
    if (!first) return;
    const secure = first[0] === 0x16 && httpsServer;
    socket.unshift(first);
    (secure ? httpsServer : httpServer).emit('connection', socket);
  });
});

listener.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\nPort ${config.port} sudah dipakai. Jalankan dengan port lain:\n  set PORT=4101 && node server.js\n`);
  } else {
    console.error(err);
  }
  process.exit(1);
});

listener.listen(config.port, config.host);

const lan = lanAddresses();
const lines = [
  '',
  `  ${config.appName} v${config.version} siap dipakai`,
  ...(haveCerts
    ? [
        `  HTTP     : http://${lan[0]?.address || 'localhost'}:${config.port}`,
        `  HTTPS    : https://${lan[0]?.address || 'localhost'}:${config.port}`,
        `  Pasang   : http://${lan[0]?.address || 'localhost'}:${config.port}/pasang`,
        '  Sertifikat: data/certs/ca.crt (instal di HP sekali)'
      ]
    : [
        `  Jaringan : http://${lan[0]?.address || 'localhost'}:${config.port}`,
        '  Tip: jalankan "node tools/make-cert.js" agar bisa dipasang sebagai aplikasi (HTTPS).'
      ]),
  `  Data     : ${config.devicesFile}`,
  haveCerts ? '' : '  Tekan Ctrl+C untuk berhenti.',
  ''
];
console.log(lines.join('\n'));

function shutdown() {
  console.log('\nMenutup SatuRemote...');
  listener.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('unhandledRejection', (err) => {
  console.error('[unhandled]', err);
});
