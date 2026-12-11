'use strict';

/**
 * Uji regresi API SatuRemote.
 * Jalankan hub lebih dulu, lalu:
 *   node tools/smoke-test.js
 *
 * Uji ini memakai perangkat demo dan Roku palsu (port 8060),
 * jadi tidak membutuhkan TV atau Broadlink sungguhan.
 */

const { start: startFakeRoku } = require('./fake-roku');

const BASE = process.env.BASE_URL || `http://127.0.0.1:${process.env.PORT || 4100}`;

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

async function waitForLearn(deviceId, { timeout = 9000 } = {}) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const result = await call(`/api/devices/${deviceId}/learn`);
    const job = result.data?.job;
    if (job && ['captured', 'timeout', 'error'].includes(job.status)) return job;
    await new Promise((resolve) => setTimeout(resolve, 400));
  }
  return null;
}

async function main() {
  console.log(`\nSatuRemote smoke test — ${BASE}\n`);

  const fakeRoku = await startFakeRoku({ port: 8060 }).catch(() => null);
  if (fakeRoku) console.log('  (Roku palsu aktif di 127.0.0.1:8060)\n');

  const health = await call('/api/health');
  check('health merespons', health.status === 200 && health.data?.ok === true, JSON.stringify(health.data));

  const state = await call('/api/state');
  check('state berisi daftar driver', state.status === 200 && Array.isArray(state.data?.drivers) && state.data.drivers.length >= 6);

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

  const acName = `AC Uji ${Date.now()}`;
  const ac = await addDevice({ kind: 'ac', driver: 'demo_ac', name: acName });
  check('tambah AC demo', ac.status === 201 && ac.data?.device?.kind === 'ac');
  const acId = ac.data?.device?.id;

  const power = await call(`/api/devices/${acId}/command`, {
    method: 'POST',
    body: { action: 'set', state: { power: true, mode: 'cool', temp: 24, fan: 'auto' } }
  });
  check('AC demo menyala', power.status === 200 && power.data?.state?.power === true);

  const learn = await call(`/api/devices/${acId}/learn`, {
    method: 'POST',
    body: { target: { type: 'state', state: { mode: 'cool', temp: 22, fan: 'low' } } }
  });
  check('mulai rekam kode AC', learn.status === 202 && learn.data?.job?.status === 'waiting');
  const job = await waitForLearn(acId);
  check('kode AC terekam', job?.status === 'captured' && job?.hasCode, job?.status);

  const buttonLearn = await call(`/api/devices/${acId}/learn`, {
    method: 'POST',
    body: { target: { type: 'button', label: 'Swing' } }
  });
  check('mulai rekam tombol tambahan', buttonLearn.status === 202);
  const buttonJob = await waitForLearn(acId);
  check('tombol Swing terekam', buttonJob?.status === 'captured');

  const refreshed = await call('/api/state');
  const acView = refreshed.data?.devices?.find((device) => device.id === acId);
  check('kode tersimpan di perangkat', (acView?.learnedStates || []).includes('cool:22:low'));
  check('tombol tambahan tersimpan', (acView?.buttonLabels || []).includes('Swing'));

  const pressButton = await call(`/api/devices/${acId}/command`, {
    method: 'POST',
    body: { action: 'button', label: 'Swing' }
  });
  check('tombol tambahan bisa dipakai', pressButton.status === 200);

  const exportResponse = await fetch(`${BASE}/api/devices/${acId}/export`);
  const exported = await exportResponse.json().catch(() => ({}));
  check('ekspor kode AC', exportResponse.status === 200 && exported?.codes?.['cool:22:low']);

  const imported = await call(`/api/devices/${acId}/import`, {
    method: 'POST',
    body: { codes: { 'cool:23:auto': 'QUJDRA==' }, buttons: { Turbo: 'QUJDRA==' } }
  });
  check('impor kode AC', imported.status === 200 && imported.data?.codes >= 2);

  const removed = await call(`/api/devices/${acId}/codes?key=${encodeURIComponent('cool:23:auto')}`, {
    method: 'DELETE'
  });
  check('hapus kode AC', removed.status === 200 && removed.data?.removed === true);

  const prefs = await call('/api/preferences', {
    method: 'POST',
    body: { tvId, acId, theme: 'dark' }
  });
  check('simpan preferensi', prefs.status === 200 && prefs.data?.preferences?.acId === acId);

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

  const missing = await call('/api/devices/tidak_ada/command', { method: 'POST', body: { action: 'key', key: 'home' } });
  check('perangkat tidak dikenal → 404', missing.status === 404);

  for (const id of created) {
    await call(`/api/devices/${id}`, { method: 'DELETE' });
  }
  const finalState = await call('/api/state');
  check('bersih-bersih perangkat uji', !(finalState.data?.devices || []).some((device) => device.name.startsWith('TV Uji') || device.name.startsWith('AC Uji') || device.name === 'Roku Palsu'));

  if (fakeRoku) await fakeRoku.close();

  console.log(`\n${passed} lulus, ${failed} gagal\n`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error('\nUji gagal:', err);
  process.exit(1);
});
