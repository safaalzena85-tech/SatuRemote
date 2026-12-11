import { api } from './api.js';
import { icon, esc, toast, modal, deviceChips, confirmDialog, promptDialog } from './ui.js';

const MODES = [
  { id: 'auto', label: 'Auto', icon: 'auto' },
  { id: 'cool', label: 'Dingin', icon: 'snow' },
  { id: 'dry', label: 'Kering', icon: 'drop' },
  { id: 'fan', label: 'Kipas', icon: 'fan' },
  { id: 'heat', label: 'Panas', icon: 'sun' }
];

const FANS = [
  { id: 'auto', label: 'Auto' },
  { id: 'low', label: 'Rendah' },
  { id: 'mid', label: 'Sedang' },
  { id: 'high', label: 'Tinggi' }
];

const modeLabel = (id) => MODES.find((mode) => mode.id === id)?.label || id;
const fanLabel = (id) => FANS.find((fan) => fan.id === id)?.label || id;
const modeIcon = (id) => MODES.find((mode) => mode.id === id)?.icon || 'auto';

const stateKey = (state) => `${state.mode}:${state.temp}:${state.fan}`;

function keyLabel(key) {
  if (key === 'off') return 'Mematikan AC';
  const [mode, temp, fan] = String(key).split(':');
  return `${modeLabel(mode)} ${temp}°C · Kipas ${fanLabel(fan)}`;
}

function describeTarget(target) {
  if (!target) return 'Kode IR';
  if (target.type === 'off') return 'Mematikan AC';
  if (target.type === 'button') return `Tombol "${target.label}"`;
  const state = target.state || {};
  return `${modeLabel(state.mode)} ${state.temp}°C · Kipas ${fanLabel(state.fan)}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function currentState(device) {
  return { power: false, mode: 'cool', temp: 24, fan: 'auto', ...(device.state || {}) };
}

function isLearned(device, state) {
  if (device.driver === 'demo_ac') return true;
  const keys = device.learnedStates || [];
  return keys.includes(stateKey(state));
}

function stateCard(device, driver) {
  const state = currentState(device);
  const on = state.power;
  const learned = isLearned(device, state);
  const status = window.saturemote?.status(device.id) || '';

  return `
    <div class="card ac-card ${on ? 'on' : 'off'}">
      <div class="ac-head">
        <div class="ac-mode-badge">
          ${icon(modeIcon(state.mode), 20)}
          <span>${esc(modeLabel(state.mode))}</span>
        </div>
        <span class="pill ${status}" data-status-for="${device.id}">${status === 'err' ? 'gagal' : status === 'busy' ? 'mengirim…' : on ? 'menyala' : 'mati'}</span>
        <button class="switch ${on ? 'on' : ''}" data-action="power" role="switch" aria-checked="${on}" aria-label="Daya AC">
          <span class="switch-knob">${icon('power', 16)}</span>
        </button>
      </div>

      <div class="temp-display">
        <button class="temp-btn" data-temp="-1" aria-label="Suhu turun">${icon('minus', 26)}</button>
        <div class="temp-value">
          <span class="temp-number">${state.temp}</span>
          <span class="temp-unit">°C</span>
          <small class="temp-caption">${on ? 'Suhu diatur' : 'Suhu target saat dinyalakan'}</small>
        </div>
        <button class="temp-btn" data-temp="1" aria-label="Suhu naik">${icon('plus', 26)}</button>
      </div>

      <div class="ac-summary">
        <span>${esc(modeLabel(state.mode))}</span>
        <span class="dot">·</span>
        <span>Kipas ${esc(fanLabel(state.fan))}</span>
        <span class="dot">·</span>
        <span>${learned ? 'kode siap' : 'kode belum ada'}</span>
      </div>

      ${!learned && on ? `
        <div class="ac-warning">
          ${icon('info', 18)}
          <div>
            <strong>Kode ${esc(modeLabel(state.mode))} ${state.temp}°C belum direkam</strong>
            <p>Rekam dari remote asli agar kombinasi ini bisa dipakai.</p>
          </div>
          <button class="btn small primary" data-action="learn-state">Rekam</button>
        </div>` : ''}
      ${!learned && !on ? `
        <div class="ac-warning subtle">
          ${icon('info', 18)}
          <div>
            <strong>Siapkan kode sebelum menyalakan</strong>
            <p>Kode ${esc(modeLabel(state.mode))} ${state.temp}°C belum ada. Rekam dulu, atau nyalakan untuk merekam otomatis.</p>
          </div>
          <button class="btn small" data-action="learn-state">Rekam</button>
        </div>` : ''}

      <div class="segments">
        <span class="segment-label">Mode</span>
        <div class="segment-row">
          ${MODES.map(
            (mode) => `
            <button class="segment ${state.mode === mode.id ? 'active' : ''}" data-mode="${mode.id}" title="${esc(mode.label)}">
              ${icon(mode.icon, 17)}<span>${esc(mode.label)}</span>
            </button>`
          ).join('')}
        </div>
      </div>

      <div class="segments">
        <span class="segment-label">Kipas</span>
        <div class="segment-row four">
          ${FANS.map(
            (fan) => `
            <button class="segment ${state.fan === fan.id ? 'active' : ''}" data-fan="${fan.id}">
              ${icon('fan', 16)}<span>${esc(fan.label)}</span>
            </button>`
          ).join('')}
        </div>
      </div>

      <div class="remote-foot">
        <button class="link-btn" data-action="test">${icon('refresh', 16)} Uji koneksi</button>
        <span class="muted tiny">${esc(driver?.label || device.driver)}${device.host ? ` · ${esc(device.host)}` : ''}</span>
      </div>
    </div>`;
}

function quickButtonsCard(device) {
  const labels = device.buttonLabels || [];
  return `
    <div class="card">
      <div class="card-head">
        <div>
          <h2>Tombol tambahan</h2>
          <p class="muted small">Swing, turbo, sleep, atau tombol lain dari remote asli</p>
        </div>
        <button class="btn small" data-action="add-button">${icon('plus', 16)} Rekam</button>
      </div>
      ${labels.length
        ? `<div class="button-grid">
            ${labels
              .map(
                (label) => `
              <button class="extra-btn" data-button="${esc(label)}">
                ${icon('bolt', 18)}<span>${esc(label)}</span>
              </button>`
              )
              .join('')}
          </div>`
        : '<p class="muted small">Belum ada tombol tambahan. Rekam tombol seperti <em>Swing</em> atau <em>Turbo</em> dari remote asli.</p>'}
    </div>`;
}

function codesCard(device) {
  const keys = device.learnedStates || [];
  return `
    <div class="card">
      <div class="card-head">
        <div>
          <h2>Kode tersimpan</h2>
          <p class="muted small">${keys.length} kombinasi · ${(device.buttonLabels || []).length} tombol</p>
        </div>
        <div class="head-actions">
          <button class="icon-btn small" data-action="export" aria-label="Ekspor kode">${icon('download', 18)}</button>
          <button class="icon-btn small" data-action="import" aria-label="Impor kode">${icon('upload', 18)}</button>
        </div>
      </div>
      ${keys.length
        ? `<details class="codes">
            <summary>Lihat daftar kode</summary>
            <ul class="code-list">
              ${keys
                .map(
                  (key) => `
                <li>
                  <span>${esc(keyLabel(key))}</span>
                  <button class="icon-btn tiny" data-delete-code="${esc(key)}" aria-label="Hapus kode">${icon('trash', 16)}</button>
                </li>`
                )
                .join('')}
            </ul>
          </details>`
        : '<p class="muted small">Belum ada kode. Kode akan muncul setelah kamu merekam dari remote AC asli.</p>'}
      <input type="file" id="importFile" accept="application/json,.json" hidden />
      <p class="muted tiny">Ekspor/impor berguna untuk mencadangkan atau berbagi profil AC ke hub lain. Kode IR bersifat khusus untuk tiap model AC.</p>
    </div>`;
}

export function openLearn(app, device, target) {
  return new Promise((resolve) => {
    let finished = false;
    let stopped = false;

    const finish = (value) => {
      if (finished) return;
      finished = true;
      stopped = true;
      modal.close();
      resolve(value);
    };

    const label = describeTarget(target);

    modal.open({
      title: 'Rekam kode IR',
      body: `
        <div class="learn">
          <div class="learn-target">
            <span class="learn-icon">${icon('recording', 26)}</span>
            <div>
              <small>Yang direkam</small>
              <strong>${esc(label)}</strong>
            </div>
          </div>
          <ol class="steps">
            <li>Atur remote AC asli ke <strong>${esc(label)}</strong>.</li>
            <li>Arahkan remote ke Broadlink, jarak ± 20 cm.</li>
            <li>Tekan salah satu tombol di remote asli.</li>
          </ol>
          <div class="learn-status waiting" id="learnStatus">
            <span class="spinner small"></span>
            <span>Menunggu sinyal inframerah…</span>
          </div>
          <p class="muted small">Batas waktu 30 detik. Broadlink dan hub harus berada di Wi-Fi yang sama.</p>
        </div>`,
      actions: [
        {
          label: 'Batal',
          onClick: () => {
            api.learnCancel(device.id).catch(() => {});
            finish(false);
          }
        }
      ],
      onClose: () => {
        if (!finished) {
          stopped = true;
          api.learnCancel(device.id).catch(() => {});
          resolve(false);
        }
      }
    });

    const statusEl = () => document.getElementById('learnStatus');
    const setStatus = (kind, html) => {
      const el = statusEl();
      if (!el) return;
      el.className = `learn-status ${kind}`;
      el.innerHTML = html;
    };

    const el = document.getElementById('modal');
    const baseHandler = el.onclick;
    el.onclick = (event) => {
      if (event.target.closest('[data-learn-retry]')) {
        run();
        return;
      }
      baseHandler(event);
    };

    let attempt = 0;

    async function run() {
      if (finished) return;
      attempt += 1;
      setStatus('waiting', '<span class="spinner small"></span><span>Menunggu sinyal inframerah…</span>');
      try {
        await api.learnStart(device.id, target);
      } catch (err) {
        setStatus('error', `<strong>Gagal memulai</strong><span>${esc(err.message)}</span><button class="btn small" data-learn-retry>Ulangi</button>`);
        return;
      }

      const startedAt = Date.now();
      while (!stopped && Date.now() - startedAt < 36000) {
        await sleep(850);
        if (stopped) return;
        const seconds = Math.round((Date.now() - startedAt) / 1000);
        setStatus(
          'waiting',
          `<span class="spinner small"></span><span>Menunggu sinyal inframerah… ${seconds}s</span>`
        );
        let result;
        try {
          result = await api.learnStatus(device.id);
        } catch {
          continue;
        }
        if (stopped) return;
        const job = result?.job;
        if (!job) {
          setStatus('error', '<strong>Sesi berakhir</strong><span>Coba rekam ulang.</span><button class="btn small" data-learn-retry>Ulangi</button>');
          return;
        }
        if (job.status === 'captured') {
          setStatus('success', `${icon('check', 18)}<span>Kode berhasil direkam dan disimpan.</span>`);
          await app.refresh({ quiet: true });
          setTimeout(() => finish(true), 850);
          return;
        }
        if (job.status === 'timeout') {
          setStatus('error', '<strong>Tidak ada sinyal</strong><span>Pastikan remote diarahkan ke Broadlink lalu coba lagi.</span><button class="btn small" data-learn-retry>Ulangi</button>');
          return;
        }
        if (job.status === 'error') {
          setStatus('error', `<strong>Gagal merekam</strong><span>${esc(job.error || 'Terjadi kesalahan')}</span><button class="btn small" data-learn-retry>Ulangi</button>`);
          return;
        }
      }
    }

    run();
  });
}

async function applyState(app, device, patch, { silent = false } = {}) {
  try {
    const result = await app.command(device, { action: 'set', state: patch });
    if (app.snapshot) {
      const local = app.snapshot.devices.find((item) => item.id === device.id);
      if (local && result.state) local.state = result.state;
    }
    app.render();
    return true;
  } catch (err) {
    if (err.code === 'NEED_LEARN' && err.body?.learn) {
      toast(err.message, 'warn', 3800);
      const learned = await openLearn(app, device, err.body.learn);
      if (learned) {
        await app.refresh({ quiet: true });
      } else {
        await app.refresh({ quiet: true });
      }
      return false;
    }
    if (!silent) toast(err.message, 'error', 4000);
    return false;
  }
}

function addButtonFlow(app, device) {
  promptDialog({
    title: 'Rekam tombol tambahan',
    label: 'Nama tombol (mis. Swing, Turbo, Sleep)',
    placeholder: 'Swing',
    confirmLabel: 'Lanjut'
  }).then(async (label) => {
    if (!label) return;
    const learned = await openLearn(app, device, { type: 'button', label });
    if (learned) toast(`Tombol "${label}" siap`, 'success');
  });
}

export function renderAc(root, app) {
  const devices = app.acDevices();
  const active = app.active('ac');
  const driver = active ? app.driverOf(active) : null;

  if (!devices.length) {
    root.innerHTML = `
      <section class="page-head">
        <div><p class="eyebrow">Remote</p><h1>AC</h1></div>
      </section>
      <div class="card empty-state">
        <div class="empty-icon">${icon('snow', 34)}</div>
        <h2>Belum ada AC</h2>
        <p>AC dikendalikan lewat infra merah. Hub memakai <strong>Broadlink RM</strong> untuk merekam dan memutar ulang sinyal dari remote AC asli.</p>
        <div class="empty-actions">
          <button class="btn primary" data-action="add">${icon('plus', 18)} Tambah AC</button>
          <button class="btn ghost" data-action="demo">${icon('sparkle', 18)} Coba demo</button>
        </div>
        <div class="notice">
          ${icon('info', 18)}
          <p>Tidak punya Broadlink? Pakai mode demo untuk melihat cara kerjanya, atau beli Broadlink RM4 Mini (± Rp200 ribu) yang mendukung ribuan model AC.</p>
        </div>
      </div>`;
  } else {
    root.innerHTML = `
      <section class="page-head">
        <div><p class="eyebrow">Remote</p><h1>AC</h1></div>
        <span class="count">${devices.length} perangkat</span>
      </section>
      ${deviceChips(devices, active?.id, 'ac')}
      ${active ? stateCard(active, driver) : ''}
      ${active ? quickButtonsCard(active) : ''}
      ${active ? codesCard(active) : ''}`;
  }

  root.onclick = async (event) => {
    if (!active) {
      if (event.target.closest('[data-action="add"]')) app.openAdd('ac');
      if (event.target.closest('[data-action="demo"]')) app.addDemo();
      return;
    }

    const selectId = event.target.closest('[data-select]')?.dataset.select;
    if (selectId) {
      await app.select('ac', selectId);
      return;
    }

    if (event.target.closest('[data-action="add-device"]')) {
      app.openAdd('ac');
      return;
    }

    const state = currentState(active);
    const tempButton = event.target.closest('[data-temp]');
    if (tempButton) {
      const delta = Number(tempButton.dataset.temp);
      const temp = Math.min(30, Math.max(16, state.temp + delta));
      if (temp === state.temp) return;
      await applyState(app, active, { temp });
      return;
    }

    const modeButton = event.target.closest('[data-mode]');
    if (modeButton) {
      if (modeButton.dataset.mode === state.mode) return;
      await applyState(app, active, { mode: modeButton.dataset.mode });
      return;
    }

    const fanButton = event.target.closest('[data-fan]');
    if (fanButton) {
      if (fanButton.dataset.fan === state.fan) return;
      await applyState(app, active, { fan: fanButton.dataset.fan });
      return;
    }

    const extra = event.target.closest('[data-button]');
    if (extra) {
      try {
        await app.command(active, { action: 'button', label: extra.dataset.button });
        toast(`Tombol ${extra.dataset.button} dikirim`, 'success');
      } catch (err) {
        toast(err.message, 'error', 4000);
      }
      return;
    }

    const deleteKey = event.target.closest('[data-delete-code]')?.dataset.deleteCode;
    if (deleteKey) {
      const yes = await confirmDialog('Hapus kode?', `${keyLabel(deleteKey)} akan dihapus dari hub.`, 'Hapus');
      if (!yes) return;
      try {
        await api.deleteCode(active.id, deleteKey);
        await app.refresh({ quiet: true });
        toast('Kode dihapus', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
      return;
    }

    const action = event.target.closest('[data-action]')?.dataset.action;
    if (!action) return;

    if (action === 'power') {
      await applyState(app, active, { power: !state.power });
    } else if (action === 'test') {
      app.testDevice(active);
    } else if (action === 'learn-state') {
      const learned = await openLearn(app, active, { type: 'state', state });
      if (learned) toast('Kode siap dipakai', 'success');
    } else if (action === 'add-button') {
      addButtonFlow(app, active);
    } else if (action === 'export') {
      window.location.href = api.exportUrl(active.id);
    } else if (action === 'import') {
      document.getElementById('importFile')?.click();
    }
  };

  const fileInput = document.getElementById('importFile');
  if (fileInput) {
    fileInput.onchange = async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const payload = JSON.parse(text);
        if (!payload || typeof payload !== 'object') throw new Error('Berkas tidak valid');
        const result = await api.importCodes(active.id, payload);
        await app.refresh({ quiet: true });
        toast(`Impor selesai: ${result.codes} kode, ${result.buttons} tombol`, 'success');
      } catch (err) {
        toast(err.message || 'Gagal mengimpor', 'error', 4000);
      } finally {
        fileInput.value = '';
      }
    };
  }
}
