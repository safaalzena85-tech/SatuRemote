'use strict';

const { EventEmitter } = require('node:events');
const crypto = require('node:crypto');
const http = require('node:http');
const https = require('node:https');

/**
 * Klien WebSocket minimal tanpa dependensi.
 * Dipakai untuk Samsung (wss port 8002) dan LG webOS (ws port 3000/3001).
 *
 * Mendukung: handshake, frame teks/biner, ping/pong, close, dan fragmentasi.
 */
class WsClient extends EventEmitter {
  constructor(url, options = {}) {
    super();
    this.url = new URL(url);
    this.options = options;
    this.readyState = 0; // 0 = belum, 1 = terbuka, 2 = menutup, 3 = tertutup
    this.socket = null;
    this.buffer = Buffer.alloc(0);
    this.fragments = [];
    this.fragmentOpcode = 0;
    this.handshakeTimer = null;
    this.destroyed = false;
  }

  connect(timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
      const secure = this.url.protocol === 'wss:';
      const transport = secure ? https : http;
      const key = crypto.randomBytes(16).toString('base64');
      const headers = {
        Connection: 'Upgrade',
        Upgrade: 'websocket',
        'Sec-WebSocket-Key': key,
        'Sec-WebSocket-Version': '13',
        ...(this.options.headers || {})
      };

      const requestOptions = {
        method: 'GET',
        hostname: this.url.hostname,
        port: this.url.port || (secure ? 443 : 80),
        path: `${this.url.pathname}${this.url.search}`,
        headers,
        agent: false,
        rejectUnauthorized: false,
        servername: this.url.hostname
      };

      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(this.handshakeTimer);
        this.readyState = 3;
        reject(err);
      };

      const req = transport.request(requestOptions);
      this.handshakeTimer = setTimeout(() => {
        req.destroy();
        fail(Object.assign(new Error('Handshake WebSocket timeout'), { code: 'TIMEOUT' }));
      }, timeoutMs);

      req.on('upgrade', (res, socket, head) => {
        if (settled) return;
        const accept = crypto
          .createHash('sha1')
          .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
          .digest('base64');
        if (res.headers['sec-websocket-accept'] !== accept) {
          socket.destroy();
          return fail(new Error('Balasan handshake WebSocket tidak valid'));
        }

        settled = true;
        clearTimeout(this.handshakeTimer);
        this.socket = socket;
        this.readyState = 1;
        socket.setNoDelay(true);
        socket.setKeepAlive(true, 30000);

        socket.on('data', (chunk) => this._onData(chunk));
        socket.on('error', (err) => this.emit('error', err));
        socket.on('close', () => {
          this.readyState = 3;
          this.emit('close');
        });

        if (head && head.length) this._onData(head);
        resolve();
        this.emit('open');
      });

      req.on('response', (res) => {
        res.resume();
        fail(new Error(`Server menolak WebSocket (HTTP ${res.statusCode})`));
      });

      req.on('error', (err) => fail(err));
      req.end();
    });
  }

  _onData(chunk) {
    this.buffer = this.buffer.length ? Buffer.concat([this.buffer, chunk]) : chunk;
    try {
      this._parse();
    } catch (err) {
      this.emit('error', err);
      this.close(1002);
    }
  }

  _parse() {
    while (this.buffer.length >= 2) {
      const first = this.buffer[0];
      const second = this.buffer[1];
      const fin = (first & 0x80) !== 0;
      const opcode = first & 0x0f;
      const masked = (second & 0x80) !== 0;
      let length = second & 0x7f;
      let offset = 2;

      if (length === 126) {
        if (this.buffer.length < 4) return;
        length = this.buffer.readUInt16BE(2);
        offset = 4;
      } else if (length === 127) {
        if (this.buffer.length < 10) return;
        const big = this.buffer.readBigUInt64BE(2);
        if (big > 32n * 1024n * 1024n) throw new Error('Frame WebSocket terlalu besar');
        length = Number(big);
        offset = 10;
      }

      if (masked) offset += 4;
      if (this.buffer.length < offset + length) return;

      let payload = this.buffer.subarray(offset, offset + length);
      if (masked) {
        const mask = this.buffer.subarray(offset - 4, offset);
        const unmasked = Buffer.allocUnsafe(length);
        for (let i = 0; i < length; i++) unmasked[i] = payload[i] ^ mask[i & 3];
        payload = unmasked;
      }
      this.buffer = this.buffer.subarray(offset + length);

      this._handleFrame(fin, opcode, payload);
    }
  }

  _handleFrame(fin, opcode, payload) {
    if (opcode === 0x8) {
      this.close(1000);
      return;
    }
    if (opcode === 0x9) {
      this._sendFrame(0x0a, payload);
      return;
    }
    if (opcode === 0x0a) return; // pong

    if (opcode === 0x0) {
      this.fragments.push(payload);
    } else {
      this.fragments = [payload];
      this.fragmentOpcode = opcode;
    }

    if (!fin) return;

    const full = Buffer.concat(this.fragments);
    this.fragments = [];
    if (this.fragmentOpcode === 0x1) {
      this.emit('message', full.toString('utf8'));
    } else if (this.fragmentOpcode === 0x2) {
      this.emit('binary', full);
    }
  }

  _sendFrame(opcode, payload) {
    if (!this.socket || this.socket.destroyed) return false;
    const mask = crypto.randomBytes(4);
    const length = payload.length;
    let header;
    if (length < 126) {
      header = Buffer.alloc(6);
      header[1] = 0x80 | length;
    } else if (length < 65536) {
      header = Buffer.alloc(8);
      header[1] = 0x80 | 126;
      header.writeUInt16BE(length, 2);
    } else {
      header = Buffer.alloc(14);
      header[1] = 0x80 | 127;
      header.writeBigUInt64BE(BigInt(length), 2);
    }
    header[0] = 0x80 | opcode;
    mask.copy(header, header.length - 4);

    const masked = Buffer.allocUnsafe(length);
    for (let i = 0; i < length; i++) masked[i] = payload[i] ^ mask[i & 3];

    try {
      this.socket.write(Buffer.concat([header, masked]));
      return true;
    } catch {
      return false;
    }
  }

  send(text) {
    return this._sendFrame(0x1, Buffer.from(text, 'utf8'));
  }

  sendJson(value) {
    return this.send(JSON.stringify(value));
  }

  close(code = 1000) {
    if (this.readyState === 3) return;
    this.readyState = 2;
    const payload = Buffer.alloc(2);
    payload.writeUInt16BE(code, 0);
    this._sendFrame(0x8, payload);
    try {
      this.socket?.end();
    } catch {
      /* noop */
    }
    setTimeout(() => {
      try {
        this.socket?.destroy();
      } catch {
        /* noop */
      }
    }, 200).unref();
    this.readyState = 3;
    this.emit('close');
  }
}

module.exports = { WsClient };
