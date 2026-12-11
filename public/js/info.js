import { icon, esc } from './ui.js';

export function renderInfo(root, app) {
  const snapshot = app.snapshot;
  const version = snapshot?.app?.version || '1.0.0';
  const devices = app.devices;

  root.innerHTML = `
    <section class="page-head">
      <div><p class="eyebrow">Tentang</p><h1>Info</h1></div>
      <span class="count">v${esc(version)}</span>
    </section>

    <div class="card hero-card">
      <div class="hero-mark">${icon('tv', 30)}</div>
      <h2>SatuRemote</h2>
      <p>Remote TV dan AC dalam satu aplikasi yang bisa dipasang di HP. Berjalan di jaringan lokal, tanpa akun, tanpa cloud.</p>
      <div class="hero-stats">
        <div><strong>${devices.length}</strong><span>perangkat</span></div>
        <div><strong>${devices.filter((device) => device.kind === 'tv').length}</strong><span>TV</span></div>
        <div><strong>${devices.filter((device) => device.kind === 'ac').length}</strong><span>AC</span></div>
      </div>
    </div>

    <div class="card">
      <h2>Cara kerja</h2>
      <div class="steps-list">
        <div class="step-item">
          <span class="step-num">1</span>
          <div><strong>Hub di komputer</strong><p>Server Node.js kecil menyala di komputer/Raspberry Pi dan tersambung ke Wi-Fi rumah.</p></div>
        </div>
        <div class="step-item">
          <span class="step-num">2</span>
          <div><strong>HP sebagai remote</strong><p>HP membuka aplikasi ini dari hub, lalu mengirim perintah lewat jaringan lokal.</p></div>
        </div>
        <div class="step-item">
          <span class="step-num">3</span>
          <div><strong>TV lewat Wi-Fi, AC lewat IR</strong><p>TV pintar dikontrol langsung lewat protokolnya sendiri. AC memakai Broadlink untuk memancarkan infra merah.</p></div>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>Dukungan perangkat</h2>
      <ul class="support-list">
        <li>
          <span class="support-name">Roku TV / TCL Roku</span>
          <span class="tag ok">tanpa hardware</span>
        </li>
        <li>
          <span class="support-name">Samsung Smart TV (Tizen)</span>
          <span class="tag ok">tanpa hardware</span>
        </li>
        <li>
          <span class="support-name">LG Smart TV (webOS)</span>
          <span class="tag ok">tanpa hardware</span>
        </li>
        <li>
          <span class="support-name">AC semua merek</span>
          <span class="tag warn">butuh Broadlink RM</span>
        </li>
        <li>
          <span class="support-name">Android TV / Google TV</span>
          <span class="tag muted">belum didukung</span>
        </li>
      </ul>
      <p class="muted small">TV lain tetap bisa dikendalikan bila punya API lokal atau lewat jembatan IR Broadlink.</p>
    </div>

    <div class="card">
      <h2>AC butuh Broadlink</h2>
      <p class="muted small">Browser di HP tidak bisa memancarkan infra merah. Karena itu hub memakai Broadlink RM4 Mini / RM Pro (sekitar Rp200–350 ribu) yang diletakkan di ruangan yang sama dengan AC.</p>
      <ol class="tips">
        <li>Rekam kode dari remote AC asli: atur mode, suhu, dan kipas, lalu tekan tombol apa saja.</li>
        <li>Ulangi untuk kombinasi yang biasa dipakai. Hub menyimpan tiap kombinasi sebagai kode IR.</li>
        <li>Swing atau turbo bisa direkam sebagai tombol tambahan.</li>
      </ol>
      <p class="muted tiny">Kode IR berbeda untuk setiap model AC. Simpan cadangan lewat tombol ekspor di tab AC.</p>
    </div>

    <div class="card">
      <h2>Pasang di HP</h2>
      <div class="install-grid">
        <div>
          <strong>Android</strong>
          <p>Buka di Chrome, lalu menu ⋮ → <em>Tambahkan ke layar utama</em> / <em>Instal aplikasi</em>.</p>
        </div>
        <div>
          <strong>iPhone / iPad</strong>
          <p>Buka di Safari, ketuk Bagikan → <em>Tambahkan ke Layar Utama</em>. Aktifkan mode standalone.</p>
        </div>
      </div>
      <p class="muted tiny">Pemasangan penuh (service worker, offline) membutuhkan HTTPS. Untuk jaringan lokal, akses lewat HTTP tetap bisa dipasang sebagai pintasan.</p>
    </div>

    <div class="card">
      <h2>Keamanan</h2>
      <p class="muted small">Hub hanya menerima akses dari alamat IP lokal dan tidak punya autentikasi. Siapa pun di Wi-Fi rumah bisa mengendalikan perangkat. Jangan buka hub ke internet tanpa lapisan keamanan tambahan.</p>
      <div class="kv">
        <span>Alamat hub</span>
        <code>${esc(location.origin)}</code>
      </div>
      <div class="kv">
        <span>Data tersimpan</span>
        <code>data/devices.json</code>
      </div>
    </div>

    <p class="footer-note">SatuRemote v${esc(version)} · dibuat untuk jaringan lokal rumah</p>`;

  root.onclick = (event) => {
    if (event.target.closest('[data-action="refresh"]')) app.refresh();
  };
}
