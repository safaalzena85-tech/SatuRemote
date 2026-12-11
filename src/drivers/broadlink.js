'use strict';

const crypto = require('node:crypto');
const dgram = require('node:dgram');
const { lanAddresses, normalizeMac } = require('../util');

/**
 * Driver Broadlink RM (RM Mini, RM Pro, RM4 Mini/Pro, RM4C).
 *
 * Broadlink dipakai untuk memancarkan sinyal infra merah AC (dan TV lama).
 * Kode IR tidak dibuat sendiri, tetapi "direkam" dari remote asli lalu
 * diputar ulang. Protokol di bawah mengikuti python-broadlink.
 */

const INIT_KEY = Buffer.from('097628343fe99e23765c1513accf8b02', 'hex');
const INIT_VECT = Buffer.from('562e17996d093d28ddb3ba695a2e6f58', 'hex');
const MAGIC = Buffer.from('5aa5aa555aa5aa55', 'hex');

const NEW_VARIANTS = new Set([
  0x51da, 0x520b, 0x6026, 0x610e, 0x61a2, 0x649b, 0x6500, 0x653c, 0x27c2, 0x27c3
]);

const DEVICE_TYPES = {
  0x2712: 'RM Pro',
  0x2719: 'RM Mini',
  0x2737: 'RM Mini',
  0x273d: 'RM Pro+',
  0x2783: 'RM Mini 3',
  0x27c2: 'RM4 Mini',
  0x27c3: 'RM4 Pro',
  0x51da: 'RM4 Mini',
  0x520b: 'RM4C Mini',
  0x6026: 'RM4 Pro',
  0x610e: 'RM4C Pro',
  0x61a2: 'RM4 Mini',
  0x649b: 'RM4 Pro',
  0x653c: 'RM4 Mini'
};

function guessVariant(devtype) {
  return NEW_VARIANTS.has(devtype) ? 'new' : 'old';
}

function checksum(buffer) {
  let sum = 0xbeaf;
  for (const byte of buffer) sum += byte;
  return sum & 0xffff;
}

function aes(key, iv, decrypt = false) {
  return decrypt
    ? crypto.createDecipheriv('aes-128-cbc', key, iv)
    : crypto.createCipheriv('aes-128-cbc', key, iv);
}

function encrypt(key, iv, data) {
  const cipher = aes(key, iv);
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(data), cipher.final()]);
}

function decrypt(key, iv, data) {
  const decipher = aes(key, iv, true);
  decipher.setAutoPadding(false);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

class BroadlinkError extends Error {
  constructor(message, code = 'BROADLINK') {
    super(message);
    this.name = 'BroadlinkError';
    this.code = code;
  }
}

class BroadlinkRemote {
  constructor(device, options = {}) {
    this.host = device.host;
    this.port = Number(device.port || 80);
    this.mac = Buffer.from(String(device.mac || '').replace(/[^0-9a-fA-F]/g, ''), 'hex');
    this.devtype = Number(device.devtype || 0);
    this.variant = device.variant === 'new' || device.variant === 'old'
      ? device.variant
      : guessVariant(this.devtype);
    this.timeout = options.timeout || 5000;
    this.count = 0x8000 + Math.floor(Math.random() * 0x7fff);
    this.id = 0;
    this.key = INIT_KEY;
    this.iv = INIT_VECT;
    this.authed = false;
    this.queue = Promise.resolve();

    if (this.mac.length !== 6) {
      throw new BroadlinkError('MAC address Broadlink tidak valid');
    }
  }

  /** Semua perintah dijalankan berurutan agar tidak berebut socket. */
  run(task) {
    const result = this.queue.then(task, task);
    this.queue = result.then(
      () => {},
      () => {}
    );
    return result;
  }

  async auth() {
    this.id = 0;
    this.key = INIT_KEY;
    const payload = Buffer.alloc(0x50);
    payload.fill(0x31, 0x04, 0x14);
    payload[0x1e] = 0x01;
    payload[0x2d] = 0x01;
    payload.write('Test 1', 0x30, 'ascii');

    const response = await this.sendPacket(0x65, payload);
    const body = decrypt(this.key, this.iv, response.subarray(0x38));
    if (body.length < 0x14) throw new BroadlinkError('Balasan autentikasi tidak lengkap');
    this.id = body.readUInt32LE(0);
    this.key = Buffer.from(body.subarray(0x04, 0x14));
    this.authed = true;
  }

  async ensureAuth() {
    if (!this.authed) await this.auth();
  }

  async sendPacket(type, payload) {
    const count = ((this.count + 1) | 0x8000) & 0xffff;
    this.count = count;

    const paddedLength = Math.max(16, Math.ceil(payload.length / 16) * 16);
    const padded = Buffer.alloc(paddedLength);
    payload.copy(padded);

    const encrypted = encrypt(this.key, this.iv, padded);
    const packet = Buffer.alloc(0x38 + encrypted.length);
    MAGIC.copy(packet, 0);
    packet.writeUInt16LE(this.devtype & 0xffff, 0x24);
    packet.writeUInt16LE(type, 0x26);
    packet.writeUInt16LE(count, 0x28);
    Buffer.from(this.mac).reverse().copy(packet, 0x2a);
    packet.writeUInt32LE(this.id >>> 0, 0x30);
    packet.writeUInt16LE(checksum(payload), 0x34);
    encrypted.copy(packet, 0x38);
    packet.writeUInt16LE(checksum(packet), 0x20);

    const response = await this.transact(packet);
    if (response.length < 0x30) throw new BroadlinkError('Paket balasan terlalu pendek');

    const expected = response.readUInt16LE(0x20);
    let total = 0xbeaf;
    for (let i = 0; i < response.length; i++) total += response[i];
    total -= response[0x20] + response[0x21];
    if ((total & 0xffff) !== expected) {
      throw new BroadlinkError('Checksum balasan tidak cocok');
    }

    const errorCode = response.readInt16LE(0x22);
    if (errorCode !== 0) {
      throw new BroadlinkError(`Broadlink menolak perintah (kode ${errorCode})`, `BL_${errorCode}`);
    }
    return response;
  }

  transact(packet) {
    return new Promise((resolve, reject) => {
      const socket = dgram.createSocket('udp4');
      let finished = false;
      let attempts = 0;

      const done = (err, data) => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        try {
          socket.close();
        } catch {
          /* noop */
        }
        if (err) reject(err);
        else resolve(data);
      };

      const send = () => {
        if (finished) return;
        attempts += 1;
        socket.send(packet, this.port, this.host, (err) => {
          if (err) return done(err);
        });
        if (attempts < 2) {
          setTimeout(() => {
            if (!finished) send();
          }, 900).unref();
        }
      };

      const timer = setTimeout(
        () => done(new BroadlinkError('Broadlink tidak merespons. Periksa IP dan Wi-Fi.', 'TIMEOUT')),
        this.timeout
      );

      socket.on('message', (msg) => done(null, msg));
      socket.on('error', (err) => done(err));
      socket.bind(() => send());
    });
  }

  commandPayload(command, data = Buffer.alloc(0)) {
    if (this.variant === 'new') {
      const header = Buffer.alloc(6);
      header.writeUInt16LE(data.length + 4, 0);
      header.writeUInt32LE(command, 2);
      return Buffer.concat([header, data]);
    }
    const header = Buffer.alloc(4);
    header.writeUInt32LE(command, 0);
    return Buffer.concat([header, data]);
  }

  async sendCommand(command, data) {
    const payload = await this.execute(command, data);
    return payload;
  }

  async execute(command, data) {
    await this.ensureAuth();
    const response = await this.sendPacket(0x6a, this.commandPayload(command, data));
    const body = decrypt(this.key, this.iv, response.subarray(0x38));
    if (this.variant === 'new') {
      if (body.length < 6) return Buffer.alloc(0);
      const length = body.readUInt16LE(0);
      if (length < 4) return Buffer.alloc(0);
      return body.subarray(6, Math.min(2 + length, body.length));
    }
    return body.subarray(4);
  }

  async sendIr(base64) {
    const code = Buffer.from(String(base64 || ''), 'base64');
    if (code.length < 6) throw new BroadlinkError('Kode IR kosong');
    try {
      await this.run(() => this.execute(0x02, code));
      return true;
    } catch (err) {
      if (await this.tryOtherVariant(0x02, code, err)) return true;
      throw err;
    }
  }

  async startLearn() {
    try {
      await this.run(() => this.execute(0x03));
    } catch (err) {
      if (await this.tryOtherVariant(0x03, Buffer.alloc(0), err)) return true;
      throw err;
    }
    return true;
  }

  async readLearn() {
    let data;
    try {
      data = await this.run(() => this.execute(0x04));
    } catch {
      return null;
    }
    if (!data || data.length < 6) return null;
    const head = data[0];
    if (head !== 0x26 && head !== 0x27 && head !== 0xb2 && head !== 0xd7) return null;
    const declared = data.readUInt16LE(2);
    const end = Math.min(data.length, 4 + declared);
    return Buffer.from(data.subarray(0, end)).toString('base64');
  }

  /**
   * Sebagian unit RM4 memakai format paket berbeda dari perkiraan awal.
   * Coba format satunya sekali, lalu ingat hasilnya.
   */
  async tryOtherVariant(command, data, originalError) {
    const other = this.variant === 'new' ? 'old' : 'new';
    const previous = this.variant;
    this.variant = other;
    try {
      await this.run(() => this.execute(command, data));
      this.variant = other;
      return true;
    } catch {
      this.variant = previous;
      throw originalError;
    }
  }

  /** Cek sensor suhu/kelembapan pada RM4 (opsional, untuk info). */
  async readSensors() {
    try {
      const data = await this.run(() => this.execute(0x24));
      if (!data || data.length < 4) return null;
      return {
        temperature: data.readInt8(0) + data.readInt8(1) / 100,
        humidity: data.readUInt8(2) + data.readUInt8(3) / 100
      };
    } catch {
      return null;
    }
  }
}

/** Mencari Broadlink lewat broadcast UDP port 80. */
function scanBroadlink({ timeout = 3000 } = {}) {
  return new Promise((resolve) => {
    const found = new Map();
    let socket;
    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    } catch {
      return resolve([]);
    }

    const now = new Date();
    const packet = Buffer.alloc(0x30);
    // Datetime: utc offset, tahun, menit, jam, yy, isoweekday, hari, bulan
    packet.writeInt32LE(-now.getTimezoneOffset() * 60, 0x08);
    packet.writeUInt16LE(now.getFullYear(), 0x0c);
    packet[0x0e] = now.getMinutes();
    packet[0x0f] = now.getHours();
    packet[0x10] = Number(String(now.getFullYear()).slice(2));
    packet[0x11] = now.getDay() === 0 ? 7 : now.getDay();
    packet[0x12] = now.getDate();
    packet[0x13] = now.getMonth() + 1;
    const local = lanAddresses()[0]?.address || '0.0.0.0';
    Buffer.from(local.split('.').map(Number).reverse()).copy(packet, 0x18);
    packet.writeUInt16LE(0, 0x1c);
    packet[0x26] = 0x06;
    packet.writeUInt16LE(checksum(packet), 0x20);

    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      for (const handle of sendTimers) clearTimeout(handle);
      try {
        socket.close();
      } catch {
        /* noop */
      }
      resolve([...found.values()]);
    };

    let done = false;
    const sendTimers = [];
    const timer = setTimeout(finish, timeout);
    socket.on('error', finish);
    socket.on('message', (msg, rinfo) => {
      if (msg.length < 0x40) return;
      const devtype = msg.readUInt16LE(0x34);
      const mac = normalizeMac(Buffer.from(msg.subarray(0x3a, 0x40)).reverse().toString('hex'));
      const name = msg
        .subarray(0x40, Math.min(msg.length, 0x7f))
        .toString('utf8')
        .split('\u0000')[0]
        .trim();
      const key = `${rinfo.address}|${mac}`;
      found.set(key, {
        driver: 'broadlink',
        kind: 'ac',
        host: rinfo.address,
        port: rinfo.port || 80,
        mac,
        devtype,
        model: DEVICE_TYPES[devtype] || `Broadlink 0x${devtype.toString(16)}`,
        name: name || DEVICE_TYPES[devtype] || 'Broadlink',
        variant: guessVariant(devtype)
      });
    });

    socket.bind(0, () => {
      try {
        socket.setBroadcast(true);
      } catch {
        /* noop */
      }
      const broadcast = '255.255.255.255';
      const send = () => {
        if (done) return;
        try {
          socket.send(packet, 80, broadcast, () => {});
          const local = lanAddresses()[0]?.address;
          if (local) {
            const parts = local.split('.');
            socket.send(packet, 80, `${parts[0]}.${parts[1]}.${parts[2]}.255`, () => {});
          }
        } catch {
          /* socket sudah ditutup */
        }
      };
      send();
      sendTimers.push(setTimeout(send, 700).unref());
      sendTimers.push(setTimeout(send, 1600).unref());
    });
  });
}

const cache = new Map();

function getRemote(device, options) {
  const cached = cache.get(device.id);
  if (cached && cached.host === device.host && cached.macString === device.mac) {
    return cached.remote;
  }
  const remote = new BroadlinkRemote(device, options);
  cache.set(device.id, { host: device.host, macString: device.mac, remote });
  return remote;
}

function forgetRemote(id) {
  cache.delete(id);
}

module.exports = {
  BroadlinkRemote,
  BroadlinkError,
  getRemote,
  forgetRemote,
  scanBroadlink,
  guessVariant,
  DEVICE_TYPES
};
