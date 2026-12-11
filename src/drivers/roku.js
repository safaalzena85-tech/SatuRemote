'use strict';

const http = require('node:http');
const { wakeOnLan } = require('../wol');

/**
 * Driver Roku (Roku TV, Roku Streaming Stick, TCL/Hisense dengan Roku OS).
 * Memakai protokol ECP bawaan pada port 8060. Tanpa pairing.
 */

const KEYS = {
  power: 'Power',
  volup: 'VolumeUp',
  voldown: 'VolumeDown',
  mute: 'VolumeMute',
  chup: 'ChannelUp',
  chdown: 'ChannelDown',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  ok: 'Select',
  back: 'Back',
  home: 'Home',
  menu: 'Info',
  play: 'Play',
  pause: 'Play',
  stop: 'Back',
  rewind: 'Rev',
  forward: 'Fwd',
  info: 'Info',
  guide: 'Info',
  search: 'Search',
  exit: 'Home',
  enter: 'Enter',
  backspace: 'Backspace',
  input: 'InputHDMI1'
};

const SOURCES = {
  hdmi1: 'InputHDMI1',
  hdmi2: 'InputHDMI2',
  hdmi3: 'InputHDMI3',
  hdmi4: 'InputHDMI4',
  tuner: 'InputTuner',
  av: 'InputAV1'
};

function request(host, method, path, timeout = 3500) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: host, port: 8060, method, path, timeout },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 200000) res.destroy();
        });
        res.on('end', () => {
          if (res.statusCode >= 200 && res.statusCode < 300) resolve({ body, status: res.statusCode });
          else reject(new Error(`Roku membalas HTTP ${res.statusCode}`));
        });
      }
    );
    req.on('timeout', () => req.destroy(new Error('Roku tidak merespons')));
    req.on('error', reject);
    req.end();
  });
}

function pick(xml, tag) {
  const match = String(xml).match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`, 'i'));
  return match ? unescapeXml(match[1].trim()) : '';
}

function unescapeXml(value) {
  return value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

async function deviceInfo(device) {
  const { body } = await request(device.host, 'GET', '/query/device-info');
  return {
    name: pick(body, 'friendly-device-name') || pick(body, 'user-device-name') || 'Roku',
    model: pick(body, 'model-name') || pick(body, 'model-number'),
    serial: pick(body, 'serial-number'),
    power: pick(body, 'power-mode') || 'On'
  };
}

async function apps(device) {
  const { body } = await request(device.host, 'GET', '/query/apps');
  const list = [];
  const re = /<app\s+id="([^"]+)"[^>]*>([\s\S]*?)<\/app>/gi;
  let match;
  while ((match = re.exec(body))) {
    list.push({ id: match[1], name: unescapeXml(match[2].trim()) });
  }
  return list.slice(0, 40);
}

async function command(device, action, payload = {}) {
  if (action === 'key') {
    const key = KEYS[payload.key];
    if (!key) throw new Error(`Tombol "${payload.key}" tidak dikenal untuk Roku`);
    if (payload.key === 'power' && device.mac) {
      try {
        await wakeOnLan(device.mac);
        await new Promise((resolve) => setTimeout(resolve, 600));
      } catch {
        /* WoL opsional */
      }
    }
    await request(device.host, 'POST', `/keypress/${encodeURIComponent(key)}`);
    return { ok: true, sent: key };
  }

  if (action === 'source') {
    const key = SOURCES[payload.source];
    if (!key) throw new Error('Sumber tidak dikenal');
    await request(device.host, 'POST', `/keypress/${key}`);
    return { ok: true, sent: key };
  }

  if (action === 'launch') {
    if (!payload.appId) throw new Error('App id kosong');
    await request(device.host, 'POST', `/launch/${encodeURIComponent(payload.appId)}`);
    return { ok: true };
  }

  if (action === 'apps') {
    return { ok: true, apps: await apps(device) };
  }

  throw new Error(`Aksi "${action}" tidak didukung Roku`);
}

module.exports = {
  id: 'roku',
  kind: 'tv',
  label: 'Roku TV',
  hint: 'Tanpa pairing. Pastikan Roku dan hub di Wi-Fi yang sama.',
  needsMac: false,
  keys: KEYS,
  sources: SOURCES,
  supportsApps: true,
  test: async (device) => ({ ok: true, ...(await deviceInfo(device)) }),
  command
};
