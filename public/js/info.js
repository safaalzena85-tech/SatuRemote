import { icon, esc, toast } from './ui.js';
import qrcode from './vendor/qrcode.js';

function isLanHost(host) {
  return (
    /^10\./.test(host) ||
    /^192\.168\./.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host) ||
    /\.local$/i.test(host)
  );
}

function hubUrls(app) {
  const list = [];
  try {
    const host = location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1' && isLanHost(host)) list.push(location.origin);
  } catch {
    /* ignore */
  }
  for (const address of app.snapshot?.hub?.addresses || []) list.push(address);
  return [...new Set(list)];
}

function qrDataUrl(url) {
  try {
    const qr = qrcode(0, 'M');
    qr.addData(url);
    qr.make();
    return qr.createDataURL(6, 4);
  } catch {
    return '';
  }
}

function copyText(text) {
  const fallback = () => {
    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.className = 'copy-helper';
    document.body.appendChild(helper);
    helper.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    document.body.removeChild(helper);
    toast(ok ? 'Alamat disalin' : `Salin manual: ${text}`, ok ? 'success' : 'error', ok ? 2200 : 5000);
  };

  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(
      () => toast('Alamat disalin', 'success', 2200),
      fallback
    );
    return;
  }
  fallback();
}

export function renderInfo(root, app) {
  const urls = hubUrls(app);
  const primary = urls[0] || location.origin;
  const qr = qrDataUrl(primary);
  const otherUrls = urls.filter((url) => url !== primary);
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

    <div class="card wap-card">
      <h2>Buka di HP</h2>
      <p class="muted small">Tidak perlu instal aplikasi. Cukup buka alamat hub di browser HP yang tersambung ke Wi-Fi yang sama. Scan kode QR di bawah dengan kamera HP.</p>
      <div class="wap-grid">
        ${qr ? `<div class="wap-qr"><img src="${qr}" alt="Kode QR untuk membuka SatuRemote di HP" width="200" height="200" /></div>` : ''}
        <div class="wap-links">
          <div class="wap-url">
            <code>${esc(primary)}</code>
            <button type="button" class="wap-copy" data-copy="${esc(primary)}">Salin</button>
          </div>
          ${otherUrls.length ? `<ul class="wap-list">${otherUrls.map((url) => `<li><code>${esc(url)}</code><button type="button" class="wap-copy" data-copy="${esc(url)}">Salin</button></li>`).join('')}</ul>` : ''}
          <p class="muted tiny">Ingin seperti aplikasi? Di Android pilih ⋮ → <em>Tambahkan ke layar utama</em>. Di iPhone ketuk Bagikan → <em>Tambahkan ke Layar Utama</em>.</p>
        </div>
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
    const copyButton = event.target.closest('[data-copy]');
    if (copyButton) {
      copyText(copyButton.dataset.copy);
      return;
    }
    if (event.target.closest('[data-action="refresh"]')) app.refresh();
  };
}
