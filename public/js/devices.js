import { icon, esc, toast, deviceChips } from './ui.js';

function kindIcon(device) {
  return device.kind === 'tv' ? 'tv' : 'snow';
}

function foundIcon(entry) {
  if (entry.kind === 'ac') return 'snow';
  return 'tv';
}

function deviceCard(device, app) {
  const driver = app.driverOf(device);
  const isActive = app.active(device.kind)?.id === device.id;
  const canPair = ['samsung', 'lg'].includes(device.driver);
  return `
    <div class="device-card">
      <div class="device-icon ${device.kind}">${icon(kindIcon(device), 22)}</div>
      <div class="device-main">
        <div class="device-title">
          <strong>${esc(device.name)}</strong>
          ${isActive ? '<span class="tag accent">aktif</span>' : ''}
        </div>
        <div class="device-meta">
          <span>${esc(driver?.label || device.driver)}</span>
          ${device.host ? `<span>${esc(device.host)}</span>` : '<span>simulasi</span>'}
          ${device.kind === 'ac' ? `<span>${device.codeCount || 0} kode</span>` : ''}
        </div>
        <div class="device-actions">
          <button class="btn tiny" data-use="${device.id}">Buka</button>
          <button class="btn tiny ghost" data-test="${device.id}">Uji</button>
          ${canPair ? `<button class="btn tiny ghost" data-pair="${device.id}">Pasangkan</button>` : ''}
          <button class="btn tiny ghost" data-rename="${device.id}">Nama</button>
          <button class="btn tiny danger" data-remove="${device.id}">Hapus</button>
        </div>
      </div>
    </div>`;
}

export function renderDevices(root, app) {
  const scan = app.scanResult || [];
  const scanning = Boolean(app.scanning);
  const known = (entry) =>
    app.devices.some((device) => device.host === entry.host && device.driver === entry.driver);

  root.innerHTML = `
    <section class="page-head">
      <div><p class="eyebrow">Hub</p><h1>Perangkat</h1></div>
      <span class="count">${app.devices.length} terdaftar</span>
    </section>

    <div class="card scan-card">
      <div class="card-head">
        <div>
          <h2>Cari di jaringan</h2>
          <p class="muted small">Roku, Samsung, LG, dan Broadlink di Wi-Fi yang sama</p>
        </div>
        <button class="btn ${scanning ? 'ghost' : 'primary'}" data-action="scan" ${scanning ? 'disabled' : ''}>
          ${scanning ? '<span class="spinner small"></span> Mencari…' : `${icon('scan', 16)} Pindai`}
        </button>
      </div>
      ${scanning
        ? `<div class="scan-progress"><div class="scan-bar"></div><p class="muted small">Memindai perangkat dan port jaringan. Bisa sampai 10 detik.</p></div>`
        : scan.length
          ? `<div class="found-list">
              ${scan
                .map(
                  (entry, index) => `
                <div class="found-item">
                  <div class="device-icon ${entry.kind}">${icon(foundIcon(entry), 20)}</div>
                  <div class="found-info">
                    <strong>${esc(entry.name || entry.model || 'Perangkat')}</strong>
                    <small>${esc(entry.model || entry.driver)} · ${esc(entry.host)}</small>
                  </div>
                  <button class="btn small ${known(entry) ? 'ghost' : 'primary'}" data-add-found="${index}" ${known(entry) ? 'disabled' : ''}>
                    ${known(entry) ? 'Ada' : 'Tambah'}
                  </button>
                </div>`
                )
                .join('')}
            </div>`
          : `<p class="muted small">Tekan pindai untuk mencari perangkat. Pastikan HP, hub, dan perangkat ada di jaringan yang sama.</p>`}
    </div>

    <div class="card">
      <div class="card-head">
        <div><h2>Perangkat terdaftar</h2><p class="muted small">Hub menyimpan kode IR dan izin pairing di sini</p></div>
        <button class="btn small ghost" data-action="manual">${icon('plus', 16)} Manual</button>
      </div>
      ${app.devices.length
        ? `<div class="device-list">${app.devices.map((device) => deviceCard(device, app)).join('')}</div>`
        : '<p class="muted small">Belum ada perangkat. Coba mode demo dari tombol manual, atau pindai jaringan.</p>'}
    </div>

    <div class="card subtle-card">
      <div class="card-head">
        <div><h2>Alamat hub</h2><p class="muted small">Buka alamat ini di HP untuk memasang aplikasi</p></div>
      </div>
      <div class="hub-address">
        <code>${esc(location.origin)}</code>
      </div>
      <p class="muted tiny">Di Android: menu browser → <em>Tambahkan ke layar utama</em>. Di iPhone: Safari → Bagikan → <em>Tambahkan ke Layar Utama</em>.</p>
    </div>`;

  root.onclick = async (event) => {
    const target = event.target.closest(
      '[data-action],[data-add-found],[data-test],[data-pair],[data-rename],[data-remove],[data-use],[data-select]'
    );
    if (!target) return;

    const selectId = target.dataset.select;
    if (selectId) {
      const device = app.devices.find((item) => item.id === selectId);
      if (device) await app.select(device.kind, device.id);
      return;
    }

    const action = target.dataset.action;
    if (action === 'scan') {
      app.startScan();
      return;
    }
    if (action === 'manual') {
      app.openManualAdd('tv');
      return;
    }

    const addIndex = target.dataset.addFound;
    if (addIndex != null) {
      const entry = scan[Number(addIndex)];
      if (!entry) return;
      const device = await app.addDevice({
        kind: entry.kind,
        driver: entry.driver,
        name: entry.name,
        host: entry.host,
        port: entry.port,
        mac: entry.mac,
        devtype: entry.devtype,
        variant: entry.variant,
        model: entry.model
      });
      if (device) app.setTab(device.kind === 'tv' ? 'tv' : 'ac');
      return;
    }

    const testId = target.dataset.test;
    if (testId) {
      const device = app.devices.find((item) => item.id === testId);
      if (device) app.testDevice(device);
      return;
    }

    const pairId = target.dataset.pair;
    if (pairId) {
      const device = app.devices.find((item) => item.id === pairId);
      if (device) app.pairDevice(device);
      return;
    }

    const renameId = target.dataset.rename;
    if (renameId) {
      const device = app.devices.find((item) => item.id === renameId);
      if (device) app.renameDevice(device);
      return;
    }

    const removeId = target.dataset.remove;
    if (removeId) {
      const device = app.devices.find((item) => item.id === removeId);
      if (device) app.removeDevice(device);
      return;
    }

    const useId = target.dataset.use;
    if (useId) {
      const device = app.devices.find((item) => item.id === useId);
      if (!device) return;
      await app.select(device.kind, device.id);
      app.setTab(device.kind === 'tv' ? 'tv' : 'ac');
    }
  };

  if (app.focusScan && !scanning) {
    app.focusScan = false;
    setTimeout(() => app.startScan(), 80);
  }
}
