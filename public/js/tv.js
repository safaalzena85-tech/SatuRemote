import { icon, esc, toast, modal, deviceChips } from './ui.js';

const SOURCE_LABELS = {
  hdmi1: 'HDMI 1',
  hdmi2: 'HDMI 2',
  hdmi3: 'HDMI 3',
  hdmi4: 'HDMI 4',
  tuner: 'Antena / TV',
  av: 'AV'
};

const TILE_CLASSES = ['tile-a', 'tile-b', 'tile-c', 'tile-d', 'tile-e', 'tile-f'];

function prominentApps(list) {
  const priority = ['netflix', 'youtube', 'disney', 'spotify', 'prime', 'hbo', 'vidio', 'viu', 'apple'];
  const scored = [...list].sort((a, b) => {
    const aScore = priority.findIndex((key) => a.name.toLowerCase().includes(key));
    const bScore = priority.findIndex((key) => b.name.toLowerCase().includes(key));
    return (aScore === -1 ? 99 : aScore) - (bScore === -1 ? 99 : bScore);
  });
  return scored.slice(0, 12);
}

function appsMarkup(app, device, driver) {
  if (!driver?.supportsApps) return '';
  const apps = app.appsFor(device.id);
  const grid = apps === null
    ? '<p class="muted small">Muat daftar aplikasi dari TV untuk membuat pintasan.</p>'
    : apps.length === 0
      ? '<p class="muted small">TV tidak mengirim daftar aplikasi.</p>'
      : `<div class="app-grid">
          ${prominentApps(apps)
            .map(
              (item, index) => `
            <button class="app-tile ${TILE_CLASSES[index % TILE_CLASSES.length]}" data-app="${esc(item.id)}">
              <span class="app-dot">${esc(item.name.trim().charAt(0).toUpperCase() || '?')}</span>
              <span class="app-name">${esc(item.name)}</span>
            </button>`
            )
            .join('')}
        </div>`;

  return `
    <div class="card">
      <div class="card-head">
        <div>
          <h2>Aplikasi</h2>
          <p class="muted small">Pintasan langsung ke aplikasi TV</p>
        </div>
        <button class="btn small" data-action="load-apps">${apps === null ? 'Muat' : 'Muat ulang'}</button>
      </div>
      ${grid}
    </div>`;
}

function remoteMarkup(active, driver) {
  const status = app_status_placeholder(active);
  return `
    <div class="card remote-card">
      <div class="remote-head">
        <button class="power-key" data-key="power" aria-label="Tombol daya">${icon('power', 24)}</button>
        <div class="remote-id">
          <strong>${esc(active.name)}</strong>
          <span>${esc(driver?.label || active.driver)}${active.host ? ` · ${esc(active.host)}` : ''}</span>
        </div>
        ${status}
      </div>

      <div class="remote-grid">
        <div class="rocker">
          <button class="rocker-btn" data-key="volup" aria-label="Volume naik">${icon('volup', 22)}</button>
          <span class="rocker-label">VOL</span>
          <button class="rocker-btn" data-key="voldown" aria-label="Volume turun">${icon('voldown', 22)}</button>
        </div>

        <div class="dpad">
          <button class="dpad-btn up" data-key="up" aria-label="Atas">${icon('up', 24)}</button>
          <button class="dpad-btn left" data-key="left" aria-label="Kiri">${icon('left', 24)}</button>
          <button class="dpad-btn ok" data-key="ok" aria-label="OK">OK</button>
          <button class="dpad-btn right" data-key="right" aria-label="Kanan">${icon('right', 24)}</button>
          <button class="dpad-btn down" data-key="down" aria-label="Bawah">${icon('down', 24)}</button>
        </div>

        <div class="rocker">
          <button class="rocker-btn" data-key="chup" aria-label="Kanal naik">${icon('chup', 22)}</button>
          <span class="rocker-label">CH</span>
          <button class="rocker-btn" data-key="chdown" aria-label="Kanal turun">${icon('chdown', 22)}</button>
        </div>
      </div>

      <div class="key-row">
        <button class="key" data-key="back">${icon('back', 21)}<span>Kembali</span></button>
        <button class="key" data-key="home">${icon('home', 21)}<span>Home</span></button>
        <button class="key" data-key="menu">${icon('menu', 21)}<span>Menu</span></button>
        <button class="key" data-key="mute">${icon('mute', 21)}<span>Bisu</span></button>
      </div>

      <div class="key-row media-row">
        <button class="key" data-key="rewind">${icon('rewind', 21)}<span>Mundur</span></button>
        <button class="key key-main" data-key="play">${icon('play', 21)}<span>Putar</span></button>
        <button class="key" data-key="forward">${icon('forward', 21)}<span>Maju</span></button>
      </div>

      <div class="key-row">
        <button class="key" data-action="source">${icon('input', 21)}<span>Sumber</span></button>
        <button class="key" data-key="guide">${icon('guide', 21)}<span>Panduan</span></button>
        <button class="key" data-key="info">${icon('info', 21)}<span>Info</span></button>
      </div>

      <div class="remote-foot">
        <button class="link-btn" data-action="test">${icon('refresh', 16)} Uji koneksi</button>
        ${['samsung', 'lg'].includes(active.driver) ? `<button class="link-btn" data-action="pair">${icon('link', 16)} Pasangkan</button>` : ''}
      </div>
    </div>`;
}

function app_status_placeholder(device) {
  const status = window.saturemote?.status(device.id) || '';
  const label = status === 'ok' ? 'siap' : status === 'err' ? 'gagal' : status === 'busy' ? 'mengirim…' : 'siap';
  return `<span class="pill ${status}" data-status-for="${device.id}">${label}</span>`;
}

async function pickSource(app, device) {
  let items = [];
  if (device.driver === 'roku' || device.driver === 'demo_tv') {
    items = Object.entries(SOURCE_LABELS).map(([value, label]) => ({ value, label }));
  } else if (device.driver === 'lg') {
    try {
      const result = await app.command(device, { action: 'inputs' });
      items = (result.inputs || []).map((input) => ({ value: input.id, label: input.name }));
    } catch (err) {
      toast(err.message, 'error', 4000);
      return;
    }
  } else if (device.driver === 'samsung') {
    try {
      await app.command(device, { action: 'source' });
      toast('TV mengganti sumber masukan', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
    return;
  }

  if (!items.length) {
    toast('Daftar sumber tidak tersedia', 'warn');
    return;
  }

  const chosen = await new Promise((resolve) => {
    modal.open({
      title: 'Pilih sumber',
      body: `<div class="picker">
        ${items
          .map(
            (item, index) => `
          <button class="option" data-pick="${index}">
            <span class="option-icon">${icon('input', 20)}</span>
            <span><strong>${esc(item.label)}</strong></span>
            ${icon('chevron', 18)}
          </button>`
          )
          .join('')}
      </div>`,
      actions: []
    });
    const el = document.getElementById('modal');
    el.onclick = (event) => {
      if (event.target.closest('[data-modal-close]')) {
        modal.close();
        resolve(null);
        return;
      }
      const index = event.target.closest('[data-pick]')?.dataset.pick;
      if (index == null) return;
      modal.close();
      resolve(items[Number(index)]);
    };
  });

  if (!chosen) return;
  try {
    if (device.driver === 'lg') await app.command(device, { action: 'source', inputId: chosen.value });
    else await app.command(device, { action: 'source', source: chosen.value });
    toast(`Sumber: ${chosen.label}`, 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

export function renderTv(root, app) {
  const devices = app.tvDevices();
  const active = app.active('tv');
  const driver = active ? app.driverOf(active) : null;

  if (!devices.length) {
    root.innerHTML = `
      <section class="page-head">
        <div><p class="eyebrow">Remote</p><h1>TV</h1></div>
      </section>
      <div class="card empty-state">
        <div class="empty-icon">${icon('tv', 34)}</div>
        <h2>Belum ada TV</h2>
        <p>Hub bisa mengendalikan Roku, Samsung Tizen, dan LG webOS lewat Wi-Fi yang sama. Tidak perlu hardware tambahan.</p>
        <div class="empty-actions">
          <button class="btn primary" data-action="add">${icon('plus', 18)} Tambah TV</button>
          <button class="btn ghost" data-action="demo">${icon('sparkle', 18)} Coba demo</button>
        </div>
        <p class="muted small">Hub: <code>node server.js</code> di komputer yang menyala.</p>
      </div>`;
  } else {
    root.innerHTML = `
      <section class="page-head">
        <div><p class="eyebrow">Remote</p><h1>TV</h1></div>
        <span class="count">${devices.length} perangkat</span>
      </section>
      ${deviceChips(devices, active?.id, 'tv')}
      ${active ? remoteMarkup(active, driver) : ''}
      ${active ? appsMarkup(app, active, driver) : ''}
      <p class="hint-line">${icon('info', 15)} Tombol dikirim lewat jaringan lokal. TV harus menyala dan berada di Wi-Fi yang sama dengan hub.</p>`;
  }

  root.onclick = async (event) => {
    const target = event.target.closest('[data-key],[data-action],[data-select],[data-app]');
    if (!target) return;

    const selected = target.dataset.select;
    if (selected) {
      await app.select('tv', selected);
      return;
    }

    if (!active) {
      if (target.dataset.action === 'add') app.openAdd('tv');
      if (target.dataset.action === 'demo') app.addDemo();
      return;
    }

    const key = target.dataset.key;
    if (key) {
      await app.sendKey(active, key);
      return;
    }

    const appId = target.dataset.app;
    if (appId) {
      try {
        await app.command(active, { action: 'launch', appId });
        toast('Aplikasi dibuka di TV', 'success');
      } catch (err) {
        toast(err.message, 'error');
      }
      return;
    }

    const action = target.dataset.action;
    if (action === 'add-device') app.openAdd('tv');
    if (action === 'add') app.openAdd('tv');
    if (action === 'demo') app.addDemo();
    if (action === 'test') app.testDevice(active);
    if (action === 'pair') app.pairDevice(active);
    if (action === 'source') pickSource(app, active);
    if (action === 'load-apps') {
      const button = target;
      button.disabled = true;
      button.textContent = 'Memuat…';
      try {
        const result = await app.command(active, { action: 'apps' });
        app.setApps(active.id, result.apps || []);
        app.render();
      } catch (err) {
        toast(err.message, 'error', 4000);
        app.setApps(active.id, []);
        app.render();
      }
    }
  };
}
