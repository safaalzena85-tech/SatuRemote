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
  const add = (url) => {
    const httpUrl = (url || '').replace(/^https:/, 'http:');
    if (httpUrl && !list.includes(httpUrl)) list.push(httpUrl);
  };
  for (const address of app.snapshot?.hub?.addresses || []) add(address);
  try {
    const host = location.hostname;
    if (host !== 'localhost' && host !== '127.0.0.1' && isLanHost(host)) add(location.origin);
  } catch {
    /* ignore */
  }
  return list;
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
  const version = app.snapshot?.app?.version || '1.0.0';
  const devices = app.devices;
  const secure = location.protocol === 'https:';
  const httpsReady = Boolean(app.snapshot?.hub?.secure);
  const httpsUrl = (app.snapshot?.hub?.addresses?.[0] || primary).replace(/^http:/, 'https:');

  root.innerHTML = `
    <section class="page-head">
      <div><p class="eyebrow">Tentang</p><h1>Info</h1></div>
      <span class="count">v${esc(version)}</span>
    </section>

    <div class="card hero-card">
      <div class="hero-mark">${icon('tv', 30)}</div>
      <h2>SatuRemote</h2>
      <p>Remote TV untuk HP. Mengendalikan Roku, Samsung, dan LG lewat Wi-Fi rumah, tanpa akun dan tanpa cloud.</p>
      <div class="hero-stats">
        <div><strong>${devices.length}</strong><span>TV terdaftar</span></div>
        <div><strong>${devices.filter((device) => device.paired).length}</strong><span>terpasang</span></div>
      </div>
    </div>

    <div class="card wap-card">
      <h2>Buka di HP</h2>
      <p class="muted small">Tidak perlu kabel. Buka alamat hub di browser HP yang tersambung ke Wi-Fi yang sama, atau scan kode QR di bawah dengan kamera HP.</p>
      <div class="wap-grid">
        ${qr ? `<div class="wap-qr"><img src="${qr}" alt="Kode QR untuk membuka SatuRemote di HP" width="200" height="200" /></div>` : ''}
        <div class="wap-links">
          <div class="wap-url">
            <code>${esc(primary)}</code>
            <button type="button" class="wap-copy" data-copy="${esc(primary)}">Salin</button>
          </div>
          ${otherUrls.length ? `<ul class="wap-list">${otherUrls.map((url) => `<li><code>${esc(url)}</code><button type="button" class="wap-copy" data-copy="${esc(url)}">Salin</button></li>`).join('')}</ul>` : ''}
          <p class="muted tiny">Alamat lain muncul bila komputer punya lebih dari satu jaringan.</p>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>Pasang di HP</h2>
      ${secure
        ? `<p class="muted small">Koneksi sudah aman (HTTPS). Di Chrome, buka menu browser lalu pilih <strong>Instal aplikasi</strong> / <em>Tambahkan ke layar utama</em>. Di iPhone, ketuk Bagikan → <em>Tambahkan ke Layar Utama</em>.</p>`
        : httpsReady
          ? `<p class="muted small">Hub sudah siap HTTPS, tetapi halaman ini dibuka lewat HTTP. Buka <code>${esc(httpsUrl)}</code> untuk mendapat tombol <strong>Instal aplikasi</strong>.</p>
           <p class="muted small">Jika sertifikat lokal belum dipercaya, buka halaman pasang untuk mengunduhnya, lalu instal sebagai sertifikat CA di HP.</p>
           <p><a class="btn primary" href="/pasang">Buka panduan pasang</a></p>`
          : `<p class="muted small">Chrome hanya mengizinkan instal penuh lewat <strong>HTTPS</strong>. Saat ini hub dibuka lewat HTTP, jadi yang tersedia hanya "Buat pintasan".</p>
           <p class="muted small">Aktifkan mode aman: jalankan <code>node tools/make-cert.js</code> di komputer, lalu buka alamat <strong>https</strong> di HP dan setujui sertifikat lokalnya. Setelah itu tombol <strong>Instal aplikasi</strong> akan muncul.</p>
           <p class="muted tiny">Detail langkah ada di README bagian "Pasang di HP".</p>`}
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
          <div><strong>TV lewat Wi-Fi</strong><p>TV Roku, Samsung, dan LG dikontrol langsung lewat protokolnya sendiri. Tidak perlu alat tambahan.</p></div>
        </div>
      </div>
    </div>

    <div class="card">
      <h2>Dukungan TV</h2>
      <ul class="support-list">
        <li>
          <span class="support-name">Roku TV / TCL Roku</span>
          <span class="tag ok">siap pakai</span>
        </li>
        <li>
          <span class="support-name">Samsung Smart TV (Tizen 2015+)</span>
          <span class="tag ok">siap pakai</span>
        </li>
        <li>
          <span class="support-name">LG Smart TV (webOS)</span>
          <span class="tag ok">siap pakai</span>
        </li>
        <li>
          <span class="support-name">Android TV / Google TV</span>
          <span class="tag muted">belum didukung</span>
        </li>
      </ul>
      <p class="muted small">TV harus berada di Wi-Fi yang sama dengan hub. Untuk Samsung/LG, setujui dialog izin yang muncul di layar TV saat pertama kali dipasangkan.</p>
    </div>

    <div class="card">
      <h2>Keamanan</h2>
      <p class="muted small">Hub hanya menerima akses dari alamat IP lokal dan tidak punya autentikasi. Siapa pun di Wi-Fi rumah bisa mengendalikan TV. Jangan buka hub ke internet tanpa lapisan keamanan tambahan.</p>
      <div class="kv">
        <span>Alamat hub</span>
        <code>${esc(location.origin)}</code>
      </div>
      <div class="kv">
        <span>Data tersimpan</span>
        <code>data/devices.json</code>
      </div>
    </div>

    <p class="footer-note">SatuRemote v${esc(version)} · remote TV untuk jaringan lokal</p>`;

  root.onclick = (event) => {
    const copyButton = event.target.closest('[data-copy]');
    if (copyButton) {
      copyText(copyButton.dataset.copy);
      return;
    }
    if (event.target.closest('[data-action="refresh"]')) app.refresh();
  };
}
