'use strict';

/**
 * Uji regresi API SatuRemote (remote TV).
 * Jalankan hub lebih dulu, lalu:
 *   node tools/smoke-test.js
 *
 * Uji ini memakai TV demo dan Roku palsu (port 8060),
 * jadi tidak membutuhkan TV sungguhan.
 */

const fs = require('node:fs');
const { start: startFakeRoku } = require('./fake-roku');
const { config } = require('../src/config');

const port = process.env.PORT || config.port;
const secure = !process.env.BASE_URL && fs.existsSync(config.certFile) && fs.existsSync(config.certKeyFile);
const BASE = process.env.BASE_URL || `${secure ? 'https' : 'http'}://127.0.0.1:${port}`;
if (BASE.startsWith('https')) process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

let passed = 0;
let failed = 0;
const created = [];

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`  ok   ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

async function call(path, { method = 'GET', body } = {}) {
  const response = await fetch(`${BASE}${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined
  });
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }
  return { status: response.status, data };
}

async function addDevice(payload) {
  const result = await call('/api/devices', { method: 'POST', body: payload });
  if (result.data?.device?.id) created.push(result.data.device.id);
  return result;
}

async function main() {
  console.log(`\nSatuRemote TV smoke test — ${BASE}\n`);

  const fakeRoku = await startFakeRoku({ port: 8060 }).catch(() => null);
  if (fakeRoku) console.log('  (Roku palsu aktif di 127.0.0.1:8060)\n');

  const health = await call('/api/health');
  check('health merespons', health.status === 200 && health.data?.ok === true, JSON.stringify(health.data));

  const state = await call('/api/state');
  check('state berisi daftar driver TV', state.status === 200 && Array.isArray(state.data?.drivers) && state.data.drivers.length >= 4);
  check('tidak ada driver AC', (state.data?.drivers || []).every((driver) => driver.kind === 'tv'));

  const demoName = `TV Uji ${Date.now()}`;
  const demo = await addDevice({ kind: 'tv', driver: 'demo_tv', name: demoName });
  check('tambah TV demo', demo.status === 201 && demo.data?.device?.kind === 'tv', JSON.stringify(demo.data));
  const tvId = demo.data?.device?.id;

  const command = await call(`/api/devices/${tvId}/command`, { method: 'POST', body: { action: 'key', key: 'home' } });
  check('TV demo menerima tombol', command.status === 200 && command.data?.ok === true && command.data?.sent === 'home');

  const apps = await call(`/api/devices/${tvId}/command`, { method: 'POST', body: { action: 'apps' } });
  check('TV demo mengirim daftar aplikasi', Array.isArray(apps.data?.apps) && apps.data.apps.length > 0);

  const test = await call(`/api/devices/${tvId}/test`, { method: 'POST' });
  check('uji TV demo', test.status === 200 && test.data?.ok === true);

  const rejectedAc = await call('/api/devices', {
    method: 'POST',
    body: { kind: 'ac', driver: 'demo_ac', name: 'AC Lama' }
  });
  check('driver AC ditolak', rejectedAc.status === 400);

  const prefs = await call('/api/preferences', {
    method: 'POST',
    body: { tvId, theme: 'dark' }
  });
  check('simpan preferensi', prefs.status === 200 && prefs.data?.preferences?.tvId === tvId);

  if (fakeRoku) {
    const roku = await addDevice({ kind: 'tv', driver: 'roku', name: 'Roku Palsu', host: '127.0.0.1' });
    const rokuId = roku.data?.device?.id;
    check('tambah Roku palsu', roku.status === 201, JSON.stringify(roku.data));

    const info = await call(`/api/devices/${rokuId}/test`, { method: 'POST' });
    check('baca info Roku', info.status === 200 && info.data?.ok === true && info.data?.name === 'Roku Uji');

    const pressed = await call(`/api/devices/${rokuId}/command`, {
      method: 'POST',
      body: { action: 'key', key: 'home' }
    });
    check('kirim tombol ke Roku', pressed.status === 200 && pressed.data?.sent === 'Home');
    check('Roku palsu menerima Home', fakeRoku.state.keys.includes('Home'));

    const source = await call(`/api/devices/${rokuId}/command`, {
      method: 'POST',
      body: { action: 'source', source: 'hdmi2' }
    });
    check('ganti sumber Roku', source.status === 200 && source.data?.sent === 'InputHDMI2');

    const rokuApps = await call(`/api/devices/${rokuId}/command`, {
      method: 'POST',
      body: { action: 'apps' }
    });
    check('daftar aplikasi Roku', (rokuApps.data?.apps || []).some((app) => app.name === 'Netflix'));

    const launch = await call(`/api/devices/${rokuId}/command`, {
      method: 'POST',
      body: { action: 'launch', appId: '12' }
    });
    check('buka aplikasi Roku', launch.status === 200 && fakeRoku.state.launches.includes('12'));
  }

  const discovery = await call('/api/discover', { method: 'POST', body: { scan: false, timeout: 1200 } });
  check('discovery tidak error', discovery.status === 200 && Array.isArray(discovery.data?.devices));
  check('discovery hanya TV', (discovery.data?.devices || []).every((entry) => entry.kind === 'tv'));

  const missing = await call('/api/devices/tidak_ada/command', { method: 'POST', body: { action: 'key', key: 'home' } });
  check('perangkat tidak dikenal → 404', missing.status === 404);

  for (const id of created) {
    await call(`/api/devices/${id}`, { method: 'DELETE' });
  }
  const finalState = await call('/api/state');
  check('bersih-bersih perangkat uji', !(finalState.data?.devices || []).some((device) => device.name.startsWith('TV Uji') || device.name === 'Roku Palsu'));

  if (fakeRoku) await fakeRoku.close();

  console.log(`\n${passed} lulus, ${failed} gagal\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('\nUji gagal:', err);
  process.exit(1);
});
