'use strict';

/**
 * Uji klien WebSocket internal (dipakai Samsung & LG) memakai server WS lokal.
 * Jalankan: node tools/ws-test.js
 */

const http = require('node:http');
const crypto = require('node:crypto');
const { WsClient } = require('../src/ws-client');

function encodeFrame(opcode, payload, fin = true) {
  const length = payload.length;
  let header;
  if (length < 126) {
    header = Buffer.alloc(2);
    header[1] = length;
  } else if (length < 65536) {
    header = Buffer.alloc(4);
    header[1] = 126;
    header.writeUInt16BE(length, 2);
  } else {
    header = Buffer.alloc(10);
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(length), 2);
  }
  header[0] = (fin ? 0x80 : 0) | opcode;
  return Buffer.concat([header, payload]);
}

function startServer() {
  const received = { text: [], pongs: 0, close: false };
  const sockets = [];
  const server = http.createServer((req, res) => {
    res.writeHead(426);
    res.end('upgrade required');
  });

  server.on('upgrade', (req, socket) => {
    sockets.push(socket);
    const key = req.headers['sec-websocket-key'];
    const accept = crypto
      .createHash('sha1')
      .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
      .digest('base64');
    socket.write(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        `Sec-WebSocket-Accept: ${accept}`,
        '',
        ''
      ].join('\r\n')
    );

    let buffer = Buffer.alloc(0);
    socket.on('data', (chunk) => {
      buffer = Buffer.concat([buffer, chunk]);
      while (buffer.length >= 2) {
        const opcode = buffer[0] & 0x0f;
        let length = buffer[1] & 0x7f;
        let offset = 2;
        if (length === 126) {
          if (buffer.length < 4) return;
          length = buffer.readUInt16BE(2);
          offset = 4;
        } else if (length === 127) {
          if (buffer.length < 10) return;
          length = Number(buffer.readBigUInt64BE(2));
          offset = 10;
        }
        const masked = (buffer[1] & 0x80) !== 0;
        if (masked) offset += 4;
        if (buffer.length < offset + length) return;

        let payload = buffer.subarray(offset, offset + length);
        if (masked) {
          const mask = buffer.subarray(offset - 4, offset);
          const out = Buffer.alloc(length);
          for (let i = 0; i < length; i++) out[i] = payload[i] ^ mask[i & 3];
          payload = out;
        }
        buffer = buffer.subarray(offset + length);

        if (opcode === 0x1) {
          const text = payload.toString('utf8');
          received.text.push(text);
          socket.write(encodeFrame(0x1, payload));
        } else if (opcode === 0x9) {
          socket.write(encodeFrame(0x0a, payload));
        } else if (opcode === 0x0a) {
          received.pongs += 1;
        } else if (opcode === 0x8) {
          received.close = true;
          socket.end();
        }
      }
    });
  });

  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, port: server.address().port, received, sockets });
    });
  });
}

function connect(url) {
  const client = new WsClient(url);
  const messages = [];
  const waiters = [];
  client.on('message', (message) => {
    messages.push(message);
    for (const waiter of [...waiters]) {
      if (waiter.test(message)) {
        waiters.splice(waiters.indexOf(waiter), 1);
        waiter.resolve(message);
      }
    }
  });
  return {
    client,
    messages,
    waitFor(test, timeout = 3000) {
      const existing = messages.find(test);
      if (existing) return Promise.resolve(existing);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error('Timeout menunggu pesan WebSocket')), timeout);
        waiters.push({
          test,
          resolve: (message) => {
            clearTimeout(timer);
            resolve(message);
          }
        });
      });
    }
  };
}

let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function main() {
  const { server, port, received, sockets } = await startServer();
  const url = `ws://127.0.0.1:${port}/socket`;
  console.log(`\nWebSocket test — ${url}\n`);

  const { client, waitFor } = connect(url);
  await client.connect(3000);
  check('handshake berhasil', client.readyState === 1);

  client.send('halo');
  const echo = await waitFor((message) => message === 'halo');
  check('kirim & terima teks', echo === 'halo');

  const medium = 'x'.repeat(200);
  client.send(medium);
  const mediumEcho = await waitFor((message) => message.length === 200);
  check('frame 200 byte', mediumEcho === medium);

  const large = 'y'.repeat(70000);
  client.send(large);
  const largeEcho = await waitFor((message) => message.length === 70000, 5000);
  check('frame 70 KB (panjang 64-bit)', largeEcho === large);

  // Server mengirim pesan terfragmentasi + ping.
  const socketFrame = encodeFrame(0x1, Buffer.from('selamat '), false);
  const continuation = encodeFrame(0x0, Buffer.from('pagi'), true);

  // Ping dan fragmentasi dikirim dari sisi server agar benar-benar diuji oleh klien.
  const second = connect(url);
  await second.client.connect(3000);
  const serverSocket = sockets[sockets.length - 1];
  serverSocket.write(Buffer.concat([encodeFrame(0x9, Buffer.from('ping')), socketFrame, continuation]));
  const fragmented = await second.waitFor((message) => message === 'selamat pagi');
  check('pesan terfragmentasi digabung', fragmented === 'selamat pagi');

  await new Promise((resolve) => setTimeout(resolve, 150));
  check('klien membalas ping dengan pong', received.pongs >= 1);

  second.client.close();
  client.close();

  await new Promise((resolve) => setTimeout(resolve, 150));
  check('koneksi tertutup rapi', client.readyState === 3);

  await new Promise((resolve) => server.close(resolve));
  console.log(`\n${passed} lulus, ${failed} gagal\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
