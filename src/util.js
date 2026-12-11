'use strict';

const crypto = require('node:crypto');
const net = require('node:net');
const os = require('node:os');

function randomId(prefix = 'dev') {
  return `${prefix}_${crypto.randomBytes(4).toString('hex')}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sendJson(res, status, data) {
  const body = Buffer.from(JSON.stringify(data));
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function sendError(res, status, error, extra = {}) {
  sendJson(res, status, { ok: false, error, ...extra });
}

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > limit) {
        reject(Object.assign(new Error('Body terlalu besar'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(Object.assign(new Error('JSON tidak valid'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function lanAddresses() {
  const out = [];
  for (const entries of Object.values(os.networkInterfaces())) {
    for (const entry of entries || []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        out.push({ address: entry.address, netmask: entry.netmask, cidr: entry.cidr });
      }
    }
  }
  return out;
}

function ipToInt(ip) {
  const parts = String(ip).split('.');
  if (parts.length !== 4) return 0;
  let value = 0;
  for (const part of parts) {
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return 0;
    value = (value << 8) | n;
  }
  return value >>> 0;
}

function intToIp(value) {
  return [24, 16, 8, 0].map((shift) => (value >>> shift) & 0xff).join('.');
}

/**
 * Daftar host pada subnet lokal. Diampuni ke /24 supaya pemindaian tetap
 * cepat walaupun jaringan memakai /16.
 */
function hostsInSubnet(address, netmask) {
  const ip = ipToInt(address);
  let mask = ipToInt(netmask);
  if (!ip || !mask) return [];

  // Batasi cakupan maksimal 256 alamat.
  const hostBits = 32 - mask.toString(2).replace(/0/g, '').length;
  if (hostBits > 8) {
    mask = (0xffffffff << 8) >>> 0;
  }

  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const hosts = [];
  for (let value = network + 1; value < broadcast && hosts.length < 254; value++) {
    hosts.push(intToIp(value));
  }
  return hosts;
}

function isPrivateAddress(raw) {
  if (!raw) return true;
  const address = String(raw).replace(/^::ffff:/, '');
  if (address === '::1' || address === '127.0.0.1') return true;
  if (!net.isIPv4(address)) return false;
  const [a, b] = address.split('.').map(Number);
  if (a === 10) return true;
  if (a === 127) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 169 && b === 254) return true;
  return false;
}

function normalizeMac(input) {
  const hex = String(input || '').replace(/[^0-9a-fA-F]/g, '').toLowerCase();
  if (hex.length !== 12) return '';
  return hex.match(/.{2}/g).join(':');
}

function cleanText(value, maxLength = 60) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .trim()
    .slice(0, maxLength);
}

function cleanHost(value) {
  const host = String(value || '').trim();
  if (!net.isIP(host) && !/^[a-z0-9][a-z0-9.-]{0,62}$/i.test(host)) return '';
  return host;
}

function withTimeout(promise, ms, message = 'Waktu habis') {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(message), { code: 'TIMEOUT' })), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

module.exports = {
  randomId,
  sleep,
  sendJson,
  sendError,
  readJson,
  lanAddresses,
  ipToInt,
  intToIp,
  hostsInSubnet,
  isPrivateAddress,
  normalizeMac,
  cleanText,
  cleanHost,
  withTimeout
};
