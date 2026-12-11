'use strict';

/**
 * Roku palsu untuk menguji driver tanpa TV sungguhan.
 * Jalankan: node tools/fake-roku.js
 */

const http = require('node:http');

function start({ port = 8060, host = '127.0.0.1' } = {}) {
  const state = { keys: [], launches: [], sources: [], power: 'On' };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const send = (status, type, body) => {
      res.writeHead(status, { 'Content-Type': type, 'Content-Length': Buffer.byteLength(body) });
      res.end(body);
    };

    if (url.pathname === '/query/device-info') {
      return send(
        200,
        'text/xml; charset=utf-8',
        `<?xml version="1.0" encoding="UTF-8"?>
<device-info>
  <friendly-device-name>Roku Uji</friendly-device-name>
  <model-name>Mock Roku TV</model-name>
  <serial-number>MOCK0001</serial-number>
  <wifi-mac>aa:bb:cc:dd:ee:ff</wifi-mac>
  <power-mode>${state.power}</power-mode>
</device-info>`
      );
    }

    if (url.pathname === '/query/apps') {
      return send(
        200,
        'text/xml; charset=utf-8',
        `<?xml version="1.0" encoding="UTF-8"?>
<apps>
  <app id="12" type="appl" version="1.0.0">Netflix</app>
  <app id="837" type="appl" version="1.0.0">YouTube</app>
  <app id="13" type="appl" version="1.0.0">Prime Video</app>
</apps>`
      );
    }

    const keypress = url.pathname.match(/^\/keypress\/(.+)$/);
    if (keypress) {
      const key = decodeURIComponent(keypress[1]);
      state.keys.push(key);
      if (key === 'Power') state.power = state.power === 'On' ? 'PowerOff' : 'On';
      return send(200, 'text/plain', 'OK');
    }

    const launch = url.pathname.match(/^\/launch\/(.+)$/);
    if (launch) {
      state.launches.push(decodeURIComponent(launch[1]));
      return send(200, 'text/plain', 'OK');
    }

    if (url.pathname === '/query/active-app') {
      return send(200, 'text/xml', '<active-app><app>Home</app></active-app>');
    }

    send(404, 'text/plain', 'not found');
  });

  return new Promise((resolve) => {
    server.listen(port, host, () => {
      resolve({
        state,
        server,
        close: () => new Promise((done) => server.close(done))
      });
    });
  });
}

if (require.main === module) {
  start().then(({ state }) => {
    console.log('  Roku palsu berjalan di http://127.0.0.1:8060');
    console.log('  Tekan Ctrl+C untuk berhenti. Tombol yang diterima akan dicetak.');
    setInterval(() => {
      if (!state.keys.length) return;
      console.log(`  keypress: ${state.keys.splice(0).join(', ')}`);
    }, 1000).unref();
  });
}

module.exports = { start };
