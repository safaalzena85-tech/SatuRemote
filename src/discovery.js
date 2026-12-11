'use strict';

const http = require('node:http');
const { config } = require('./config');
const { lanAddresses, hostsInSubnet, normalizeMac, sleep } = require('./util');
const { ssdpSearch, fetchDescription, guessDriverFromSsid } = require('./ssdp');
const { scanPorts } = require('./wol');
const { scanBroadlink } = require('./drivers/broadlink');

/**
 * Pencarian perangkat: SSDP (Roku/Samsung/LG), broadcast Broadlink,
 * dan pemindaian port pada subnet lokal sebagai cadangan.
 */

function httpGet({ host, port, path, timeout = 2200 }) {
  return new Promise((resolve) => {
    const req = http.get({ hostname: host, port, path, timeout }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (chunk) => {
        body += chunk;
        if (body.length > 100000) res.destroy();
      });
      res.on('end', () => resolve(body));
    });
    req.on('timeout', () => {
      req.destroy();
      resolve('');
    });
    req.on('error', () => resolve(''));
  });
}

function pickXml(xml, tag) {
  const match = String(xml).match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? match[1].trim().replace(/&amp;/g, '&') : '';
}

async function identify(host, ports) {
  if (ports.has(8060)) {
    const xml = await httpGet({ host, port: 8060, path: '/query/device-info' });
    if (xml.includes('device-info')) {
      return {
        driver: 'roku',
        kind: 'tv',
        host,
        name: pickXml(xml, 'friendly-device-name') || pickXml(xml, 'user-device-name') || 'Roku',
        model: pickXml(xml, 'model-name') || '',
        mac: normalizeMac(pickXml(xml, 'wifi-mac') || pickXml(xml, 'ethernet-mac')),
        paired: true
      };
    }
  }

  if (ports.has(8001)) {
    const body = await httpGet({ host, port: 8001, path: '/api/v2/' });
    try {
      const info = JSON.parse(body);
      return {
        driver: 'samsung',
        kind: 'tv',
        host,
        name: info?.device?.name || 'Samsung TV',
        model: info?.device?.modelName || '',
        mac: normalizeMac(info?.device?.wifiMac || ''),
        paired: false
      };
    } catch {
      /* bukan Samsung */
    }
  }

  if (ports.has(3000) || ports.has(3001)) {
    return {
      driver: 'lg',
      kind: 'tv',
      host,
      name: 'LG TV',
      model: 'webOS',
      paired: false
    };
  }

  return null;
}

async function discover({ scan = true, timeout = config.discoverMs } = {}) {
  const results = new Map();
  const deadline = Date.now() + timeout;

  const add = (entry) => {
    if (!entry || !entry.driver || !entry.host) return;
    const key = `${entry.driver}|${entry.host}`;
    const previous = results.get(key) || {};
    const merged = { ...previous, ...entry };
    // Jangan menimpa nama bagus dengan nama generik.
    if (previous.name && previous.name !== 'LG TV' && entry.name === 'LG TV') {
      merged.name = previous.name;
    }
    results.set(key, merged);
  };

  const ssdpTask = (async () => {
    const entries = await ssdpSearch({ timeout: Math.min(3200, timeout) });
    const seen = new Set();
    await Promise.all(
      entries.map(async (entry) => {
        if (seen.has(entry.address)) return;
        seen.add(entry.address);
        const guess = guessDriverFromSsid(entry);
        const description = await fetchDescription(entry.location);
        if (!guess) return;
        add({
          driver: guess,
          kind: 'tv',
          host: entry.address,
          name:
            description?.friendlyName ||
            (guess === 'lg' ? 'LG TV' : guess === 'samsung' ? 'Samsung TV' : 'Roku'),
          model: description?.modelName || '',
          paired: false
        });
      })
    );
  })();

  const broadlinkTask = scanBroadlink({ timeout: Math.min(3000, timeout) }).then((list) => {
    for (const item of list) add(item);
  });

  await Promise.allSettled([ssdpTask, broadlinkTask]);

  if (scan && Date.now() < deadline) {
    const hosts = [];
    for (const entry of lanAddresses()) {
      for (const host of hostsInSubnet(entry.address, entry.netmask)) {
        if (!hosts.includes(host)) hosts.push(host);
      }
    }
    if (hosts.length) {
      const remaining = deadline - Date.now();
      const ports = await scanPorts(hosts, [8060, 8001, 3000], {
        timeout: Math.max(180, Math.min(320, remaining / 4)),
        concurrency: 80
      });
      const identifications = [...ports.entries()].map(([host, openPorts]) =>
        identify(host, openPorts).catch(() => null)
      );
      for (const entry of await Promise.all(identifications)) add(entry);
    }
  }

  // Tunggu sebentar agar SSDP yang lambat tetap sempat masuk.
  if (Date.now() < deadline) await sleep(Math.min(400, deadline - Date.now()));

  return {
    scannedMs: timeout - Math.max(0, deadline - Date.now()),
    devices: [...results.values()]
      .filter((entry) => entry.driver)
      .sort((a, b) => a.name.localeCompare(b.name))
  };
}

module.exports = { discover, identify };
