'use strict';

const { WsClient } = require('../ws-client');
const { wakeOnLan } = require('../wol');

/**
 * Driver LG webOS (2014 ke atas). Port 3000 (ws) dengan fallback 3001 (wss).
 * Pemakaian pertama memunculkan dialog izin di TV; kita menyimpan client-key.
 */

const REQUEST_URIS = {
  power: 'ssap://system/turnOff',
  volup: 'ssap://audio/volumeUp',
  voldown: 'ssap://audio/volumeDown',
  chup: 'ssap://tv/channelUp',
  chdown: 'ssap://tv/channelDown',
  play: 'ssap://media.controls/play',
  pause: 'ssap://media.controls/pause',
  stop: 'ssap://media.controls/stop',
  rewind: 'ssap://media.controls/rewind',
  forward: 'ssap://media.controls/fastForward',
  home: 'ssap://system.launcher/launch',
  apps: 'ssap://com.webos.applicationManager/listApps',
  launch: 'ssap://system.launcher/launch',
  inputs: 'ssap://tv/getExternalInputList',
  switchInput: 'ssap://tv/switchInput',
  volume: 'ssap://audio/getVolume'
};

const POINTER_KEYS = {
  up: 'UP',
  down: 'DOWN',
  left: 'LEFT',
  right: 'RIGHT',
  ok: 'ENTER',
  back: 'BACK',
  exit: 'EXIT',
  info: 'INFO',
  guide: 'GUIDE',
  menu: 'MENU'
};

const sessions = new Map();

class LgSession {
  constructor(device, ctx) {
    this.device = device;
    this.ctx = ctx;
    this.client = null;
    this.pointer = null;
    this.pointerPath = '';
    this.clientKey = device.clientKey || '';
    this.connecting = null;
    this.pending = new Map();
    this.counter = 0;
    this.lastSeen = 0;
    this.secure = false;
  }

  async connect({ timeout = 20000 } = {}) {
    if (this.client && this.client.readyState === 1) return this;
    if (this.connecting) return this.connecting;
    this.connecting = this._connect(timeout).finally(() => {
      this.connecting = null;
    });
    return this.connecting;
  }

  async _connect(timeout) {
    const errors = [];
    for (const secure of [false, true]) {
      try {
        return await this._open(secure, timeout);
      } catch (err) {
        errors.push(err.message);
        try {
          this.client?.close();
        } catch {
          /* noop */
        }
        this.client = null;
      }
    }
    throw new Error(`Tidak bisa terhubung ke LG: ${errors.join(' / ')}`);
  }

  _open(secure, timeout) {
    return new Promise((resolve, reject) => {
      const protocol = secure ? 'wss' : 'ws';
      const port = secure ? 3001 : 3000;
      const client = new WsClient(`${protocol}://${this.device.host}:${port}`);
      this.client = client;
      this.secure = secure;
      let settled = false;

      const succeed = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(this);
      };
      const fail = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err);
      };

      const timer = setTimeout(
        () => fail(new Error('Waktu habis menunggu izin di TV')),
        timeout
      );

      client.on('error', (err) => fail(err));
      client.on('close', () => {
        if (this.client === client) this.client = null;
        this.pointer = null;
        if (!settled) fail(new Error('Koneksi ke LG terputus'));
      });

      client.on('message', (raw) => {
        this.lastSeen = Date.now();
        let message;
        try {
          message = JSON.parse(raw);
        } catch {
          return;
        }

        if (message.type === 'registered') {
          const key = message.payload?.['client-key'];
          if (key && key !== this.clientKey) {
            this.clientKey = key;
            this.ctx.update(this.device.id, { clientKey: key });
          }
          succeed();
          return;
        }

        const pending = message.id && this.pending.get(message.id);
        if (pending) {
          this.pending.delete(message.id);
          clearTimeout(pending.timer);
          if (message.type === 'error') {
            pending.reject(new Error(message.error || 'Perintah LG ditolak'));
          } else {
            const payload = message.payload || {};
            if (payload.returnValue === false) {
              pending.reject(new Error(payload.errorText || 'Perintah LG gagal'));
            } else {
              pending.resolve(payload);
            }
          }
        }
      });

      client
        .connect(Math.min(timeout, 8000))
        .then(() => {
          client.sendJson({
            id: `reg_${Date.now()}`,
            type: 'register',
            payload: {
              ...(this.clientKey ? { 'client-key': this.clientKey } : {}),
              pairingType: 'PROMPT',
              'client-info': {
                'device-name': 'SatuRemote',
                'device-version': '1.0.0',
                'app-version': '1.0.0'
              }
            }
          });
        })
        .catch(fail);
    });
  }

  async request(uri, payload, timeout = 6000) {
    await this.connect();
    const id = `req_${++this.counter}_${Date.now()}`;
    if (!this.client?.sendJson({ id, type: 'request', uri, payload })) {
      throw new Error('Koneksi ke LG terputus');
    }
    this.lastSeen = Date.now();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error('LG tidak membalas perintah'));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
    });
  }

  async pointerButton(name) {
    const pointer = await this.getPointer();
    pointer.send(JSON.stringify({ type: 'button', name }));
    this.lastSeen = Date.now();
  }

  async getPointer() {
    if (this.pointer && this.pointer.readyState === 1) return this.pointer;
    if (!this.pointerPath) {
      const payload = await this.request('ssap://com.webos.service.networkinput/getPointerInputSocket');
      this.pointerPath = payload.socketPath || '';
      if (!this.pointerPath) throw new Error('Pointer LG tidak tersedia');
    }
    const pointer = new WsClient(this.pointerPath);
    await pointer.connect(5000);
    pointer.on('error', () => {
      this.pointer = null;
    });
    pointer.on('close', () => {
      this.pointer = null;
      this.pointerPath = '';
    });
    this.pointer = pointer;
    return pointer;
  }

  close() {
    try {
      this.client?.close();
      this.pointer?.close();
    } catch {
      /* noop */
    }
    this.client = null;
    this.pointer = null;
    this.pointerPath = '';
  }
}

function getSession(device, ctx) {
  let session = sessions.get(device.id);
  if (!session) {
    session = new LgSession(device, ctx);
    sessions.set(device.id, session);
  }
  session.device = device;
  session.ctx = ctx;
  if (session.lastSeen && Date.now() - session.lastSeen > 10 * 60 * 1000) session.close();
  return session;
}

async function apps(device, ctx) {
  const payload = await getSession(device, ctx).request(REQUEST_URIS.apps);
  const list = Array.isArray(payload.apps) ? payload.apps : [];
  return list
    .filter((app) => app.id && app.title)
    .map((app) => ({ id: app.id, name: app.title }))
    .slice(0, 40);
}

async function command(device, action, payload, ctx) {
  const session = getSession(device, ctx);

  if (action === 'key') {
    const key = payload.key;
    if (key === 'mute') {
      const volume = await session.request(REQUEST_URIS.volume);
      await session.request('ssap://audio/setMute', { mute: !volume.muted });
      return { ok: true, muted: !volume.muted };
    }
    if (key === 'home') {
      await session.request(REQUEST_URIS.home, { id: 'com.webos.app.home' });
      return { ok: true };
    }
    if (key === 'power') {
      if (device.mac) {
        try {
          await wakeOnLan(device.mac);
        } catch {
          /* noop */
        }
      }
      await session.request(REQUEST_URIS.power);
      return { ok: true };
    }
    const uri = REQUEST_URIS[key];
    if (uri) {
      await session.request(uri);
      return { ok: true, sent: key };
    }
    const pointerKey = POINTER_KEYS[key];
    if (pointerKey) {
      await session.pointerButton(pointerKey);
      return { ok: true, sent: pointerKey };
    }
    throw new Error(`Tombol "${key}" tidak dikenal untuk LG`);
  }

  if (action === 'apps') {
    return { ok: true, apps: await apps(device, ctx) };
  }

  if (action === 'launch') {
    if (!payload.appId) throw new Error('App id kosong');
    await session.request(REQUEST_URIS.launch, { id: payload.appId });
    return { ok: true };
  }

  if (action === 'inputs') {
    const payloadResult = await session.request(REQUEST_URIS.inputs);
    return {
      ok: true,
      inputs: (payloadResult.devices || []).map((input) => ({
        id: input.id,
        name: input.label || input.id
      }))
    };
  }

  if (action === 'source') {
    if (!payload.inputId) throw new Error('Pilih sumber lebih dulu');
    await session.request(REQUEST_URIS.switchInput, { inputId: payload.inputId });
    return { ok: true };
  }

  throw new Error(`Aksi "${action}" tidak didukung LG`);
}

module.exports = {
  id: 'lg',
  kind: 'tv',
  label: 'LG webOS',
  hint: 'Setujui permintaan koneksi di TV saat pertama dipakai.',
  needsMac: false,
  supportsApps: true,
  keys: REQUEST_URIS,
  async test(device, ctx) {
    const session = getSession(device, ctx);
    try {
      await session.connect({ timeout: 8000 });
    } catch (err) {
      return { ok: false, paired: Boolean(device.clientKey), message: err.message };
    }
    return { ok: true, paired: Boolean(session.clientKey) };
  },
  async connect(device, ctx) {
    const session = getSession(device, ctx);
    await session.connect({ timeout: 25000 });
    return { ok: true, paired: Boolean(session.clientKey) };
  },
  command,
  forget(id) {
    const session = sessions.get(id);
    if (session) session.close();
    sessions.delete(id);
  }
};
