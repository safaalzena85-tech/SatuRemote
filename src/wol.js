'use strict';

const dgram = require('node:dgram');
const net = require('node:net');

/**
 * Alat bantu jaringan: Wake-on-LAN dan pemindaian port pada subnet lokal.
 */

function parseMac(mac) {
  const clean = String(mac || '').replace(/[^0-9a-fA-F]/g, '');
  if (clean.length !== 12) return null;
  return Buffer.from(clean, 'hex');
}

function wakeOnLan(mac, address = '255.255.255.255') {
  const macBuffer = parseMac(mac);
  if (!macBuffer) return Promise.reject(new Error('MAC address tidak valid'));
  const packet = Buffer.alloc(6 + 16 * 6, 0xff);
  for (let i = 0; i < 16; i++) macBuffer.copy(packet, 6 + i * 6);

  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    socket.once('error', (err) => {
      try {
        socket.close();
      } catch {
        /* noop */
      }
      reject(err);
    });
    socket.bind(() => {
      socket.setBroadcast(true);
      let pending = 3;
      const done = () => {
        if (--pending > 0) return;
        try {
          socket.close();
        } catch {
          /* noop */
        }
        resolve(true);
      };
      for (let i = 0; i < 3; i++) {
        socket.send(packet, 9, address, done);
      }
    });
  });
}

function probePort(host, port, timeout = 300) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeout);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

async function scanPorts(hosts, ports, { timeout = 320, concurrency = 64 } = {}) {
  const targets = [];
  for (const host of hosts) {
    for (const port of ports) targets.push({ host, port });
  }

  const results = new Map();
  let index = 0;

  async function worker() {
    while (index < targets.length) {
      const target = targets[index++];
      const open = await probePort(target.host, target.port, timeout);
      if (open) {
        if (!results.has(target.host)) results.set(target.host, new Set());
        results.get(target.host).add(target.port);
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, targets.length) }, worker));
  return results;
}

module.exports = { wakeOnLan, scanPorts, probePort, parseMac };
