'use strict';

const dgram = require('node:dgram');
const { lanAddresses } = require('./util');

/**
 * SSDP (UPnP) discovery: mencari Roku, Samsung Tizen, dan LG webOS
 * yang mengumumkan diri di jaringan lokal.
 */

const SSDP_ADDRESS = '239.255.255.250';
const SSDP_PORT = 1900;

const TARGETS = [
  'roku:ecp',
  'urn:roku-com:device:player:1',
  'urn:samsung.com:device:RemoteControlReceiver:1',
  'urn:schemas-upnp-org:device:MediaRenderer:1'
];

function parseHeaders(text) {
  const headers = {};
  for (const line of text.split(/\r?\n/).slice(1)) {
    const index = line.indexOf(':');
    if (index === -1) continue;
    headers[line.slice(0, index).trim().toLowerCase()] = line.slice(index + 1).trim();
  }
  return headers;
}

async function ssdpSearch({ timeout = 3500 } = {}) {
  return new Promise((resolve) => {
    const results = new Map();
    let socket;
    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    } catch {
      return resolve([]);
    }

    const finish = () => {
      clearTimeout(timer);
      try {
        socket.close();
      } catch {
        /* noop */
      }
      resolve([...results.values()]);
    };

    const timer = setTimeout(finish, timeout);

    socket.on('error', finish);
    socket.on('message', (msg, rinfo) => {
      const text = msg.toString('utf8', 0, Math.min(msg.length, 4096));
      if (!text.startsWith('HTTP/1.1 200')) return;
      const headers = parseHeaders(text);
      if (!headers.location) return;
      const key = `${rinfo.address}|${headers.usn || headers.location}`;
      results.set(key, {
        address: rinfo.address,
        location: headers.location,
        server: headers.server || '',
        st: headers.st || '',
        usn: headers.usn || '',
        model: headers['x-model'] || ''
      });
    });

    socket.bind(0, () => {
      try {
        socket.setBroadcast(true);
      } catch {
        /* noop */
      }
      for (const st of TARGETS) {
        const message = [
          'M-SEARCH * HTTP/1.1',
          `HOST: ${SSDP_ADDRESS}:${SSDP_PORT}`,
          'MAN: "ssdp:discover"',
          'MX: 2',
          `ST: ${st}`,
          'USER-AGENT: SatuRemote/1.0 UPnP/1.1',
          '',
          ''
        ].join('\r\n');
        socket.send(Buffer.from(message), SSDP_PORT, SSDP_ADDRESS, () => {});
      }
    });
  });
}

/** Membaca XML deskripsi perangkat untuk mendapat nama/model. */
function fetchDescription(location, timeout = 2500) {
  return new Promise((resolve) => {
    let url;
    try {
      url = new URL(location);
    } catch {
      return resolve(null);
    }
    if (url.protocol !== 'http:') return resolve(null);

    const req = require('node:http').get(
      { hostname: url.hostname, port: url.port || 80, path: url.pathname + url.search, timeout },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 65536) {
            res.destroy();
            return resolve(null);
          }
        });
        res.on('end', () => {
          const pick = (tag) => {
            const match = body.match(new RegExp(`<${tag}>([^<]+)</${tag}>`, 'i'));
            return match ? match[1].trim() : '';
          };
          resolve({
            friendlyName: pick('friendlyName'),
            modelName: pick('modelName'),
            manufacturer: pick('manufacturer')
          });
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve(null);
    });
    req.on('error', () => resolve(null));
  });
}

function guessDriverFromSsid(entry) {
  const haystack = `${entry.st} ${entry.usn} ${entry.server} ${entry.model}`.toLowerCase();
  if (haystack.includes('roku')) return 'roku';
  if (haystack.includes('samsung')) return 'samsung';
  if (haystack.includes('lg') || haystack.includes('webos')) return 'lg';
  return '';
}

module.exports = { ssdpSearch, fetchDescription, guessDriverFromSsid, lanAddresses };
