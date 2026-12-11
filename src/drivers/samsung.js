'use strict';

const http = require('node:http');
const { WsClient } = require('../ws-client');
const { wakeOnLan } = require('../wol');
const { normalizeMac } = require('../util');

/**
 * Driver Samsung Smart TV (Tizen, 2015 ke atas).
 * Remote dikirim via WebSocket aman di port 8002. TV akan menampilkan dialog
 * "Allow" pada pemakaian pertama, lalu memberi token yang kita simpan.
 */

const KEYS = {
  power: 'KEY_POWER',
  volup: 'KEY_VOLUP',
  voldown: 'KEY_VOLDOWN',
  mute: 'KEY_MUTE',
  chup: 'KEY_CHUP',
  chdown: 'KEY_CHDOWN',
  up: 'KEY_UP',
  down: 'KEY_DOWN',
  left: 'KEY_LEFT',
  right: 'KEY_RIGHT',
  ok: 'KEY_ENTER',
  back: 'KEY_RETURN',
  home: 'KEY_HOME',
  menu: 'KEY_MENU',
  guide: 'KEY_GUIDE',
  info: 'KEY_INFO',
  play: 'KEY_PLAY',
  pause: 'KEY_PAUSE',
  stop: 'KEY_STOP',
  rewind: 'KEY_REWIND',
  forward: 'KEY_FF',
  input: 'KEY_HDMI',
  exit: 'KEY_EXIT',
  search: 'KEY_SEARCH',
  enter: 'KEY_ENTER',
  settings: 'KEY_TOOLS',
  source: 'KEY_SOURCE',
  smart: 'KEY_CONTENTS'
};

const sessions = new Map();

class SamsungSession {
  constructor(device, ctx) {
    this.device = device;
    this.ctx = ctx;
    this.client = null;
    this.connecting = null;
    this.token = device.token || '';
    this.lastSeen = 0;
  }

  get idleMs() {
    return Date.now() - this.lastSeen;
  }

  async connect({ waitForToken = false, timeout = 12000 } = {}) {
    if (this.client && this.client.readyState === 1) return this;
    if (this.connecting) return this.connecting;
    this.connecting = this._connect({ waitForToken, timeout }).finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  _connect({ waitForToken, timeout }) {
    return new Promise((resolve, reject) => {
      const name = Buffer.from('SatuRemote').toString('base64');
      const token = this.token ? `&token=${encodeURIComponent(this.token)}` : '';
      const url = `wss://${this.device.host}:8002/api/v2/channels/samsung.remote.control?name=${name}${token}`;
      const client = new WsClient(url, { headers: { Origin: `http://${this.device.host}` } });
      this.client = client;

      let settled = false;
      let connectEventAt = 0;
      let sawToken = Boolean(this.token);

      const succeed = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearInterval(poll);
        resolve(this);
      };

      const fail = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearInterval(poll);
        try {
          client.close();
        } catch {
          /* noop */
        }
        reject(err);
      };

      const timer = setTimeout(() => {
        if (connectEventAt || this.token) succeed();
        else fail(new Error('TV tidak membalas. Cek IP TV dan izinkan koneksi di TV.'));
      }, timeout);

      const poll = setInterval(() => {
        if (sawToken || (connectEventAt && Date.now() - connectEventAt > 1500)) succeed();
      }, 250);

      client.on('error', (err) => {
        if (!settled) fail(err);
      });

      client.on('close', () => {
        if (this.client === client) this.client = null;
        if (!settled) fail(new Error('Koneksi ke TV terputus'));
      });

      client.on('message', (raw) => {
        this.lastSeen = Date.now();
        let message;
        try {
          message = JSON.parse(raw);
        } catch {
          return;
        }
        const token = message?.data?.token;
        if (token && token !== this.token) {
          this.token = token;
          this.ctx.update(this.device.id, { token });
        }
        if (message?.event === 'ms.channel.connect') {
          connectEventAt = Date.now();
          if (this.token) sawToken = true;
          if (waitForToken && !this.token) {
            // Dialog izin mungkin belum disetujui. Tunggu sampai timeout.
          } else {
            succeed();
          }
        }
        if (message?.event === 'ms.channel.unauthorized') {
          if (!waitForToken) fail(new Error('TV meminta izin. Coba lagi lalu setujui dialog di TV.'));
        }
      });

      client.connect(8000).catch(fail);
    });
  }

  async sendKey(keyName) {
    if (!keyName) throw new Error('Tombol kosong');
    await this.connect();
    const message = {
      method: 'ms.channel.emit',
      params: {
        event: 'ms.remote.control',
        to: 'host',
        data: {
          Cmd: 'Click',
          DataOfCmd: keyName,
          Option: 'false',
          TypeOfRemote: 'SendRemoteKey'
        }
      }
    };
    if (!this.client?.sendJson(message)) throw new Error('Koneksi ke TV terputus');
    this.lastSeen = Date.now();
  }

  close() {
    try {
      this.client?.close();
    } catch {
      /* noop */
    }
    this.client = null;
  }
}

function getSession(device, ctx) {
  let session = sessions.get(device.id);
  if (!session) {
    session = new SamsungSession(device, ctx);
    sessions.set(device.id, session);
  }
  session.device = device;
  session.ctx = ctx;
  if (session.idleMs > 10 * 60 * 1000) session.close();
  return session;
}

function forget(id) {
  const session = sessions.get(id);
  if (session) session.close();
  sessions.delete(id);
}

async function deviceInfo(device) {
  return new Promise((resolve) => {
    const req = http.get(
      { hostname: device.host, port: 8001, path: '/api/v2/', timeout: 3000 },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => {
          body += chunk;
        });
        res.on('end', () => {
          try {
            const parsed = JSON.parse(body);
            resolve({
              name: parsed?.device?.name || 'Samsung TV',
              model: parsed?.device?.modelName || '',
              mac: parsed?.device?.wifiMac || ''
            });
          } catch {
            resolve({});
          }
        });
      }
    );
    req.on('timeout', () => {
      req.destroy();
      resolve({});
    });
    req.on('error', () => resolve({}));
  });
}

async function command(device, action, payload, ctx) {
  if (action === 'key') {
    const key = KEYS[payload.key];
    if (!key) throw new Error(`Tombol "${payload.key}" tidak dikenal untuk Samsung`);
    if (payload.key === 'power') {
      const session = getSession(device, ctx);
      const wasConnected = session.client && session.client.readyState === 1;
      if (!wasConnected && device.mac) {
        try {
          // Coba koneksi singkat dulu: bila TV menyala, tombol power tetap
          // dikirim. Bila gagal (TV standby), bangunkan lewat Wake-on-LAN.
          await session.connect({ timeout: 3500 });
        } catch {
          try {
            await wakeOnLan(device.mac);
            return { ok: true, woke: true };
          } catch {
            /* biarkan percobaan tombol di bawah memberi pesan error */
          }
        }
      }
    }
    await getSession(device, ctx).sendKey(key);
    return { ok: true, sent: key };
  }

  if (action === 'source') {
    await getSession(device, ctx).sendKey('KEY_HDMI');
    return { ok: true };
  }

  throw new Error(`Aksi "${action}" tidak didukung Samsung`);
}

module.exports = {
  id: 'samsung',
  kind: 'tv',
  label: 'Samsung Smart TV',
  hint: 'Tizen 2015+. TV akan menampilkan dialog izin saat pertama dipakai.',
  needsMac: false,
  supportsApps: false,
  keys: KEYS,
  async test(device, ctx) {
    const info = await deviceInfo(device);
    if (info.mac && !device.mac) ctx.update(device.id, { mac: normalizeMac(info.mac) });
    return {
      ok: true,
      name: info.name || device.name,
      model: info.model,
      mac: info.mac ? normalizeMac(info.mac) : '',
      paired: Boolean(device.token)
    };
  },
  async connect(device, ctx) {
    const session = getSession(device, ctx);
    await session.connect({ waitForToken: true, timeout: 18000 });
    let mac = device.mac;
    if (!mac) {
      const info = await deviceInfo(device).catch(() => ({}));
      const normalized = normalizeMac(info.mac || '');
      if (normalized) {
        mac = normalized;
        ctx.update(device.id, { mac: normalized });
      }
    }
    return { ok: true, paired: Boolean(session.token), mac };
  },
  command,
  forget
};
