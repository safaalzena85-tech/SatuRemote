'use strict';

/**
 * Membuat sertifikat HTTPS lokal untuk hub SatuRemote.
 *
 *   node tools/make-cert.js
 *
 * Hasilnya di data/certs/:
 *   ca.crt      -> sertifikat otoritas (instal di HP sekali saja)
 *   ca.key      -> kunci CA (jangan dibagikan)
 *   server.crt  -> sertifikat hub (memuat IP LAN saat ini)
 *   server.key  -> kunci hub
 *
 * CA dibuat sekali dan dipakai ulang, jadi HP yang sudah mempercayai CA
 * tetap percaya saat sertifikat server diperbarui (mis. IP berubah).
 */

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { config } = require('../src/config');
const { lanAddresses } = require('../src/util');

function findOpenssl() {
  const candidates = [
    process.env.OPENSSL,
    'openssl',
    'C:\\Program Files\\Git\\usr\\bin\\openssl.exe',
    'C:\\Program Files\\Git\\bin\\openssl.exe',
    'C:\\Program Files (x86)\\Git\\usr\\bin\\openssl.exe',
    '/usr/bin/openssl',
    '/usr/local/bin/openssl'
  ].filter(Boolean);

  for (const candidate of candidates) {
    try {
      execFileSync(candidate, ['version'], { stdio: 'ignore' });
      return candidate;
    } catch {
      /* coba kandidat berikutnya */
    }
  }
  return null;
}

function run(openssl, args) {
  execFileSync(openssl, args, { stdio: 'pipe' });
}

function main() {
  const openssl = findOpenssl();
  if (!openssl) {
    console.error(
      '\nOpenSSL tidak ditemukan.\n' +
        'Windows: pasang Git for Windows (menyertakan openssl), lalu jalankan lagi.\n' +
        'Atau set OPENSSL ke lokasi openssl.exe.\n'
    );
    process.exit(1);
  }

  const certDir = path.join(config.dataDir, 'certs');
  fs.mkdirSync(certDir, { recursive: true });

  const caKey = path.join(certDir, 'ca.key');
  const caCrt = path.join(certDir, 'ca.crt');
  const srvKey = path.join(certDir, 'server.key');
  const srvCrt = path.join(certDir, 'server.crt');
  const srvCsr = path.join(certDir, 'server.csr');
  const extFile = path.join(certDir, 'server.ext');

  const haveCa = fs.existsSync(caKey) && fs.existsSync(caCrt);
  if (!haveCa) {
    console.log('Membuat CA lokal…');
    run(openssl, ['genrsa', '-out', caKey, '2048']);
    run(openssl, [
      'req', '-x509', '-new', '-nodes',
      '-key', caKey,
      '-sha256', '-days', '3650',
      '-out', caCrt,
      '-subj', '/CN=SatuRemote Local CA/O=SatuRemote',
      '-addext', 'basicConstraints=critical,CA:TRUE',
      '-addext', 'keyUsage=critical,keyCertSign,cRLSign',
      '-addext', 'subjectKeyIdentifier=hash'
    ]);
  } else {
    console.log('CA lokal sudah ada, dipakai ulang.');
  }

  const addresses = lanAddresses().map((entry) => entry.address);
  if (!addresses.length) addresses.push('127.0.0.1');
  const san = ['DNS:localhost', 'IP:127.0.0.1', ...addresses.map((ip) => `IP:${ip}`)];

  fs.writeFileSync(
    extFile,
    [
      'basicConstraints=CA:FALSE',
      'keyUsage=digitalSignature,keyEncipherment',
      'extendedKeyUsage=serverAuth',
      `subjectAltName=${san.join(',')}`,
      ''
    ].join('\n'),
    'utf8'
  );

  console.log(`Membuat sertifikat server untuk: ${addresses.join(', ')}`);
  run(openssl, ['genrsa', '-out', srvKey, '2048']);
  run(openssl, [
    'req', '-new',
    '-key', srvKey,
    '-out', srvCsr,
    '-subj', '/CN=SatuRemote/O=SatuRemote'
  ]);
  run(openssl, [
    'x509', '-req',
    '-in', srvCsr,
    '-CA', caCrt,
    '-CAkey', caKey,
    '-CAcreateserial',
    '-out', srvCrt,
    '-days', '825',
    '-sha256',
    '-extfile', extFile
  ]);

  for (const file of [srvCsr, extFile]) {
    try {
      fs.rmSync(file, { force: true });
    } catch {
      /* noop */
    }
  }

  fs.writeFileSync(
    path.join(certDir, 'meta.json'),
    JSON.stringify({ createdAt: new Date().toISOString(), addresses }, null, 2),
    'utf8'
  );

  console.log('\nSertifikat siap:');
  console.log(`  ${caCrt}`);
  console.log(`  ${srvCrt}`);
  console.log('\nLangkah di HP:');
  console.log(`  1. Buka http://${addresses[0]}:${config.port}/pasang lalu unduh sertifikat CA.`);
  console.log('  2. Instal sebagai sertifikat CA (Android: Setelan → Keamanan → Instal sertifikat → CA).');
  console.log('     iPhone: buka profil, Setelan → Umum → VPN & Perangkat → Instal, lalu aktifkan di Certificate Trust Settings.');
  console.log(`  3. Buka https://${addresses[0]}:${config.port} dan pilih "Instal aplikasi".`);
  console.log('\nJalankan ulang hub (node server.js) agar mode HTTPS aktif.\n');
}

main();
