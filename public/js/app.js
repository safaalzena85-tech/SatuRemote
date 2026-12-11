import { api } from './api.js';
import { icon, toast, modal, confirmDialog, promptDialog, esc } from './ui.js';
import { renderTv } from './tv.js';
import { renderAc } from './ac.js';
import { renderDevices } from './devices.js';
import { renderInfo } from './info.js';

const state = {
  snapshot: null,
  tab: 'tv',
  lastTab: '',
  status: new Map(),
  apps: new Map(),
  offline: false,
  scanning: false,
  focusScan: false,
  scanResult: []
};

const DRIVER_KINDS = { tv: ['roku', 'samsung', 'lg', 'demo_tv'], ac: ['broadlink', 'demo_ac'] };

const app = {
  get snapshot() {
    return state.snapshot;
  },
  get devices() {
    return state.snapshot?.devices || [];
  },
  get drivers() {
    return state.snapshot?.drivers || [];
  },
  get offline() {
    return state.offline;
  },
  get scanning() {
    return state.scanning;
  },
  set scanning(value) {
    state.scanning = Boolean(value);
  },
  get scanResult() {
    return state.scanResult;
  },
  set scanResult(value) {
    state.scanResult = Array.isArray(value) ? value : [];
  },
  get focusScan() {
    return state.focusScan;
  },
  set focusScan(value) {
    state.focusScan = Boolean(value);
  },
  tvDevices() {
    return this.devices.filter((device) => device.kind === 'tv');
  },
  acDevices() {
    return this.devices.filter((device) => device.kind === 'ac');
  },
  driverOf(device) {
    return this.drivers.find((driver) => driver.id === device.driver) || null;
  },
  active(kind) {
    const list = kind === 'tv' ? this.tvDevices() : this.acDevices();
    const preferred = kind === 'tv' ? state.snapshot?.preferences?.tvId : state.snapshot?.preferences?.acId;
    return list.find((device) => device.id === preferred) || list[0] || null;
  },
  status(id) {
    return state.status.get(id) || '';
  },
  setStatus(id, value) {
    state.status.set(id, value);
    const holder = document.querySelector(`[data-status-for="${id}"]`);
    if (!holder) return;
    holder.className = `pill ${value === 'ok' ? 'ok' : value === 'err' ? 'err' : value === 'busy' ? 'busy' : ''}`;
    holder.textContent = value === 'ok' ? 'siap' : value === 'err' ? 'gagal' : value === 'busy' ? 'mengirim…' : 'siap';
  },
  appsFor(id) {
    return state.apps.has(id) ? state.apps.get(id) : null;
  },
  setApps(id, list) {
    state.apps.set(id, Array.isArray(list) ? list : []);
  },
  async refresh({ quiet = false } = {}) {
    try {
      const snapshot = await api.state();
      state.snapshot = snapshot;
      state.offline = false;
      document.documentElement.dataset.theme = snapshot.preferences?.theme || 'dark';
      this.updateHub();
      this.render();
    } catch (err) {
      state.offline = true;
      this.updateHub();
      if (!quiet) {
        this.render();
        toast(err.message || 'Hub tidak terjangkau', 'error', 4000);
      }
    }
  },
  updateHub() {
    const label = document.getElementById('hubLabel');
    const dot = document.getElementById('hubDot');
    if (!label) return;
    label.textContent = state.offline ? 'Hub tidak terjangkau' : 'Terhubung ke hub';
    if (dot) dot.className = `hub-dot ${state.offline ? 'off' : 'on'}`;
    const banner = document.getElementById('offlineBanner');
    if (banner) banner.hidden = !state.offline;
  },
  render() {
    const view = document.getElementById('view');
    if (!view) return;
    const scroll = window.scrollY;
    if (!state.snapshot) {
      view.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon">${icon('wifi', 34)}</div>
          <h2>Hub belum tersambung</h2>
          <p>Aplikasi ini butuh server SatuRemote di jaringan yang sama. Jalankan <code>node server.js</code> di komputer, lalu buka alamat jaringannya dari HP.</p>
          <button class="btn primary" data-action="retry">Coba lagi</button>
        </div>`;
      view.onclick = (event) => {
        if (event.target.closest('[data-action="retry"]')) this.refresh();
      };
    } else if (state.tab === 'tv') {
      renderTv(view, app);
    } else if (state.tab === 'ac') {
      renderAc(view, app);
    } else if (state.tab === 'devices') {
      renderDevices(view, app);
    } else {
      renderInfo(view, app);
    }

    document.querySelectorAll('[data-tab]').forEach((button) => {
      const active = button.dataset.tab === state.tab;
      button.classList.toggle('active', active);
      button.setAttribute('aria-selected', String(active));
    });

    if (state.lastTab !== state.tab) window.scrollTo(0, 0);
    else window.scrollTo(0, scroll);
    state.lastTab = state.tab;
  },
  setTab(tab, { focusScan = false } = {}) {
    if (!['tv', 'ac', 'devices', 'info'].includes(tab)) return;
    state.tab = tab;
    state.focusScan = focusScan;
    location.hash = tab === 'tv' ? '' : `#${tab}`;
    this.render();
  },
  async select(kind, id) {
    if (!id) return;
    try {
      const key = kind === 'tv' ? 'tvId' : 'acId';
      const result = await api.preferences({ [key]: id });
      if (state.snapshot) state.snapshot.preferences = result.preferences;
      this.render();
    } catch (err) {
      toast(err.message, 'error');
    }
  },
  async command(device, payload) {
    this.setStatus(device.id, 'busy');
    try {
      const result = await api.command(device.id, payload);
      this.setStatus(device.id, 'ok');
      return result;
    } catch (err) {
      this.setStatus(device.id, 'err');
      throw err;
    }
  },
  async sendKey(device, key) {
    try {
      await this.command(device, { action: 'key', key });
    } catch (err) {
      toast(err.message, 'error');
    }
  },
  async testDevice(device, { quiet = false } = {}) {
    this.setStatus(device.id, 'busy');
    try {
      const result = await api.test(device.id);
      if (result.ok === false) {
        this.setStatus(device.id, 'err');
        if (!quiet) toast(result.error || 'Perangkat tidak merespons', 'error', 3600);
        return result;
      }
      this.setStatus(device.id, 'ok');
      if (!quiet) {
        const extra = result.model ? ` · ${result.model}` : '';
        toast(`${device.name} merespons${extra}`, 'success');
      }
      return result;
    } catch (err) {
      this.setStatus(device.id, 'err');
      if (!quiet) toast(err.message, 'error', 4000);
      return { ok: false, error: err.message };
    }
  },
  async pairDevice(device) {
    const driver = this.driverOf(device);
    if (!driver || driver.id === 'roku' || driver.id.startsWith('demo_')) {
      return this.testDevice(device);
    }
    const isSamsung = driver.id === 'samsung';
    modal.open({
      title: isSamsung ? 'Sambungkan ke Samsung TV' : 'Sambungkan ke LG TV',
      body: `
        <div class="pairing">
          <div class="spinner"></div>
          <p class="modal-text">Perhatikan layar TV. Jika muncul permintaan izin, pilih <strong>Izinkan / Allow</strong>.</p>
          <p class="muted small">${isSamsung ? 'Dialog biasanya muncul beberapa detik setelah TV dinyalakan.' : 'LG akan menampilkan kode pairing. Setujui lewat remote TV.'}</p>
        </div>`,
      actions: [{ label: 'Tutup', onClick: () => modal.close() }]
    });
    try {
      const result = await api.connect(device.id);
      modal.close();
      await this.refresh({ quiet: true });
      if (result.paired) toast('TV berhasil dipasangkan', 'success');
      else toast('Terhubung, tetapi izin belum diberikan. Coba lagi dan setujui di TV.', 'warn', 5000);
    } catch (err) {
      modal.close();
      toast(err.message, 'error', 5000);
    }
  },
  openAdd(kind = 'tv') {
    const demo = kind === 'tv' ? 'demo_tv' : 'demo_ac';
    modal.open({
      title: 'Tambah perangkat',
      body: `
        <div class="add-options">
          <button class="option" data-add-mode="scan">
            <span class="option-icon">${icon('scan', 22)}</span>
            <span><strong>Cari otomatis</strong><small>Pindai Wi-Fi untuk Roku, Samsung, LG, dan Broadlink</small></span>
            ${icon('chevron', 18)}
          </button>
          <button class="option" data-add-mode="manual">
            <span class="option-icon">${icon('link', 22)}</span>
            <span><strong>Isi alamat manual</strong><small>Masukkan IP perangkat sendiri</small></span>
            ${icon('chevron', 18)}
          </button>
          <button class="option" data-add-mode="demo">
            <span class="option-icon">${icon('sparkle', 22)}</span>
            <span><strong>Coba mode demo</strong><small>Tambahkan TV dan AC simulasi</small></span>
            ${icon('chevron', 18)}
          </button>
        </div>`,
      actions: []
    });

    const el = document.getElementById('modal');
    el.onclick = async (event) => {
      const close = event.target.closest('[data-modal-close]');
      if (close) return modal.close();
      const mode = event.target.closest('[data-add-mode]')?.dataset.addMode;
      if (!mode) return;
      modal.close();
      if (mode === 'scan') this.setTab('devices', { focusScan: true });
      if (mode === 'manual') this.openManualAdd(kind);
      if (mode === 'demo') await this.addDemo();
    };
  },
  openManualAdd(kind = 'tv') {
    const options = DRIVER_KINDS[kind]
      .map((id) => {
        const driver = this.drivers.find((item) => item.id === id);
        return driver ? `<option value="${esc(id)}">${esc(driver.label)}</option>` : '';
      })
      .join('');

    modal.open({
      title: 'Tambah manual',
      body: `
        <form id="manualForm" class="form" autocomplete="off">
          <label class="field">
            <span>Nama perangkat</span>
            <input name="name" type="text" placeholder="${kind === 'tv' ? 'TV Ruang Tamu' : 'AC Kamar'}" required />
          </label>
          <label class="field">
            <span>Jenis driver</span>
            <select name="driver">${options}</select>
          </label>
          <label class="field">
            <span>Alamat IP</span>
            <input name="host" type="text" inputmode="decimal" placeholder="192.168.1.20" />
          </label>
          <label class="field" data-mac-field hidden>
            <span>MAC address (wajib untuk Broadlink)</span>
            <input name="mac" type="text" placeholder="a1:b2:c3:d4:e5:f6" />
          </label>
          <label class="field" data-broadlink-field hidden>
            <span>Tipe Broadlink</span>
            <select name="broadlinkType">
              <option value="0x51da">RM4 Mini / RM4 Pro (baru)</option>
              <option value="0x27c2">RM4 Mini / Pro (lama)</option>
              <option value="0x273d">RM Pro+</option>
              <option value="0x2712">RM Pro / RM2</option>
              <option value="0x2737">RM Mini 3</option>
            </select>
          </label>
          <p class="muted small">Menemukan IP sendiri? Lihat daftar perangkat di router, atau pakai tombol pindai.</p>
        </form>`,
      actions: [
        { label: 'Batal', onClick: () => modal.close() },
        {
          label: 'Tambah',
          variant: 'primary',
          onClick: async () => {
            const form = document.getElementById('manualForm');
            if (!form) return;
            if (!form.reportValidity()) return;
            const data = new FormData(form);
            const driver = String(data.get('driver') || '');
            const payload = {
              kind,
              driver,
              name: String(data.get('name') || ''),
              host: String(data.get('host') || ''),
              mac: String(data.get('mac') || ''),
              devtype: driver === 'broadlink' ? parseInt(String(data.get('broadlinkType') || '0'), 16) : 0
            };
            modal.close();
            await this.addDevice(payload);
          }
        }
      ]
    });

    const form = document.getElementById('manualForm');
    const syncFields = () => {
      const driver = form?.querySelector('[name="driver"]')?.value || '';
      const macField = form?.querySelector('[data-mac-field]');
      const broadlinkField = form?.querySelector('[data-broadlink-field]');
      const hostField = form?.querySelector('[name="host"]');
      if (macField) macField.hidden = !(driver === 'broadlink' || driver === 'samsung' || driver === 'lg');
      if (broadlinkField) broadlinkField.hidden = driver !== 'broadlink';
      if (hostField) hostField.required = !driver.startsWith('demo');
    };
    form?.querySelector('[name="driver"]')?.addEventListener('change', syncFields);
    syncFields();
  },
  async addDevice(payload) {
    try {
      const result = await api.addDevice(payload);
      await this.refresh({ quiet: true });
      const device = this.devices.find((item) => item.id === result.device.id) || result.device;
      await this.select(device.kind, device.id);
      this.setTab(device.kind === 'tv' ? 'tv' : 'ac');
      toast(result.existing ? 'Perangkat sudah ada' : `${device.name} ditambahkan`, 'success');
      if (!result.existing && (device.driver === 'samsung' || device.driver === 'lg')) {
        setTimeout(() => this.pairDevice(device), 350);
      }
      return device;
    } catch (err) {
      toast(err.message, 'error', 4200);
      return null;
    }
  },
  async addDemo() {
    const tv = this.devices.find((device) => device.driver === 'demo_tv');
    const ac = this.devices.find((device) => device.driver === 'demo_ac');
    if (!tv) await this.addDevice({ kind: 'tv', driver: 'demo_tv', name: 'TV Demo' });
    if (!ac) await this.addDevice({ kind: 'ac', driver: 'demo_ac', name: 'AC Demo' });
    await this.refresh({ quiet: true });
    toast('Mode demo siap dipakai', 'success');
  },
  async startScan() {
    if (this.scanning) return;
    this.scanning = true;
    this.render();
    try {
      const result = await api.discover({ scan: true });
      this.scanResult = result.devices || [];
      toast(
        this.scanResult.length ? `${this.scanResult.length} perangkat ditemukan` : 'Tidak ada perangkat baru ditemukan',
        this.scanResult.length ? 'success' : 'warn',
        3800
      );
    } catch (err) {
      this.scanResult = [];
      toast(err.message, 'error', 4000);
    } finally {
      this.scanning = false;
      this.render();
    }
  },
  async renameDevice(device) {
    const name = await promptDialog({ title: 'Ubah nama', label: 'Nama perangkat', value: device.name });
    if (!name) return;
    try {
      await api.patchDevice(device.id, { name });
      await this.refresh({ quiet: true });
      toast('Nama diperbarui', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  },
  async removeDevice(device) {
    const yes = await confirmDialog(
      'Hapus perangkat?',
      `"${device.name}" akan dihapus beserta kode IR yang tersimpan di hub.`,
      'Hapus'
    );
    if (!yes) return;
    try {
      await api.deleteDevice(device.id);
      state.apps.delete(device.id);
      state.status.delete(device.id);
      await this.refresh({ quiet: true });
      toast('Perangkat dihapus', 'success');
    } catch (err) {
      toast(err.message, 'error');
    }
  },
  toggleTheme() {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    localStorage.setItem('saturemote.theme', next);
    if (state.snapshot) state.snapshot.preferences.theme = next;
    api.preferences({ theme: next }).catch(() => {});
    this.render();
  }
};

/* ------------------------------- bootstrap ------------------------------- */

const savedTheme = localStorage.getItem('saturemote.theme');
if (savedTheme) document.documentElement.dataset.theme = savedTheme;

document.querySelectorAll('[data-tab]').forEach((button) => {
  button.addEventListener('click', () => app.setTab(button.dataset.tab));
});

document.getElementById('themeBtn')?.addEventListener('click', () => app.toggleTheme());
document.getElementById('retryBtn')?.addEventListener('click', () => app.refresh());
document.getElementById('offlineBanner')?.addEventListener('click', () => app.refresh());

const hash = location.hash.replace('#', '');
if (['tv', 'ac', 'devices', 'info'].includes(hash)) state.tab = hash;

window.addEventListener('hashchange', () => {
  const next = location.hash.replace('#', '') || 'tv';
  if (next !== state.tab) app.setTab(next);
});

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

window.saturemote = app;
app.refresh();

setInterval(() => {
  if (!document.hidden) app.refresh({ quiet: true });
}, 45000);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) app.refresh({ quiet: true });
});
