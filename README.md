# SatuRemote

Remote **TV** untuk HP. Satu aplikasi untuk mengendalikan **Roku**, **Samsung Tizen**, dan **LG webOS** lewat Wi-Fi rumah, tanpa akun dan tanpa cloud. Bisa dipasang di layar utama HP seperti aplikasi biasa (PWA).

SatuRemote terdiri dari dua bagian:

1. **Hub** — server Node.js kecil yang menyala di komputer/Raspberry Pi dan berbicara ke TV.
2. **Aplikasi di HP** — remote yang dibuka dari browser HP (atau aplikasi terpasang), lalu mengirim perintah ke hub lewat Wi-Fi yang sama.

Tidak ada `npm install`, tidak ada proses build, dan tidak ada dependensi pihak ketiga. Semua memakai modul bawaan Node dan JavaScript browser.

## Fitur

- Remote **Roku**, **Samsung Tizen**, dan **LG webOS** lewat Wi-Fi lokal.
- Tombol lengkap: power, volume, channel, navigasi, Home, Back, input/sumber, dan pemutar media.
- Daftar aplikasi TV (Roku/LG) sebagai pintasan langsung.
- Pencarian TV otomatis (SSDP + pindai port subnet).
- Tambah TV manual dengan alamat IP (dan MAC opsional untuk Wake-on-LAN).
- Mode **demo** untuk mencoba tampilan tanpa TV.
- Tema terang/gelap, tampilan ramah HP, dan bisa dipasang sebagai PWA.
- **HTTPS lokal opsional** (sertifikat buatan sendiri) supaya Chrome menampilkan tombol **Instal aplikasi**.
- Data tersimpan lokal di `data/devices.json`.

## Persyaratan

- **Node.js 18.17 atau lebih baru** (disarankan Node 20/22/24).
- HP dan hub berada di **jaringan Wi-Fi yang sama**.
- TV yang didukung dan tersambung ke Wi-Fi yang sama.

Tidak perlu `npm install`.

## Menjalankan

```powershell
cd saturemote
node server.js
```

Di Windows, bisa juga klik dua kali **`mulai-hub.bat`**.

Saat berjalan, hub menampilkan alamatnya:

```
  SatuRemote v1.0.0 siap dipakai
  Jaringan : http://192.168.2.11:4100

  Tip: jalankan "node tools/make-cert.js" agar bisa dipasang sebagai aplikasi (HTTPS).
  Data     : ...\saturemote\data\devices.json
```

Buka alamat **Jaringan** dari HP. Jangan tutup jendela hub selama aplikasi dipakai.

Port lain:

```powershell
$env:PORT=4101; node server.js
```

```bash
PORT=4101 node server.js
```

## Pasang di HP (agar punya ikon aplikasi)

Chrome hanya menampilkan **Instal aplikasi** pada alamat **HTTPS**. Karena hub berada di jaringan lokal (tanpa domain publik), SatuRemote memakai **sertifikat lokal** yang dibuat sekali di komputer. Satu port (default `4100`) melayani **HTTP dan HTTPS sekaligus**, jadi alamat lama tetap jalan.

### 1. Buat sertifikat (sekali di komputer)

```powershell
node tools/make-cert.js
```

Perintah ini membuat:

- `data/certs/ca.crt` — sertifikat otoritas yang diinstal di HP.
- `data/certs/server.crt` + `server.key` — sertifikat hub untuk IP LAN saat ini.

Lalu jalankan ulang hub (`node server.js`). Hub akan menampilkan:

```
  HTTP     : http://192.168.2.11:4100
  HTTPS    : https://192.168.2.11:4100
  Pasang   : http://192.168.2.11:4100/pasang
```

> Jika alamat IP komputer berubah, jalankan `node tools/make-cert.js` lagi lalu restart hub. Sertifikat CA dipakai ulang, jadi HP yang sudah mempercayainya tidak perlu diatur ulang.

### 2. Instal sertifikat CA di HP

Buka **`http://<ip-hub>:4100/pasang`** dari HP, lalu ikuti langkah di halaman itu.

**Android (Chrome):**

1. Ketuk **Unduh sertifikat CA**.
2. Buka **Setelan → Keamanan → Enkripsi & kredensial → Instal sertifikat → Sertifikat CA**.
3. Pilih **Instal meskipun tidak ada peringatan**, lalu pilih berkas `saturemote-ca.crt` dari folder Download.

**iPhone/iPad (Safari):**

1. Ketuk **Unduh sertifikat CA** dan izinkan profil diunduh.
2. **Setelan → Umum → VPN & Perangkat → Instal** profil tersebut.
3. **Setelan → Umum → Tentang → Certificate Trust Settings**, lalu aktifkan *full trust* untuk **SatuRemote Local CA**.

### 3. Pasang aplikasi

1. Buka **`https://<ip-hub>:4100`** di HP (perhatikan **https**).
2. **Android Chrome:** menu ⋮ → **Instal aplikasi** (atau **Tambahkan ke layar utama**).
3. **iPhone Safari:** tombol Bagikan → **Tambahkan ke Layar Utama**.

Setelah terpasang, SatuRemote muncul sebagai ikon aplikasi dan terbuka tanpa address bar. Hub tetap harus menyala selama aplikasi dipakai.

> Bila yang muncul hanya **"Buat pintasan"**, berarti halaman masih dibuka lewat HTTP atau sertifikat CA belum dipercaya. Ulangi langkah 2, lalu buka alamat **https**.

### Tanpa HTTPS

Aplikasi tetap bisa dipakai lewat `http://<ip-hub>:4100` dengan **Tambahkan ke layar utama** (pintasan). Bedanya, pintasan membuka Chrome dan service worker (mode offline) tidak aktif.

## Cara pakai

### Menambah TV

1. Buka tab **TV** → **Tambah**.
2. Pilih **Cari otomatis** (pindai Wi-Fi), **Isi alamat manual**, atau **Coba mode demo**.
3. Setelah TV ditambahkan, tekan tombol remote. Untuk Samsung/LG, setujui dialog izin yang muncul di layar TV.

### Pindah TV

Bila ada lebih dari satu TV, ketuk chip nama TV di bagian atas remote. TV yang sedang dipakai ditandai **aktif**.

## Dukungan perangkat

| Perangkat | Kebutuhan | Status |
| --- | --- | --- |
| Roku TV / TCL Roku / Hisense Roku | Wi-Fi sama, port 8060 | Didukung |
| Samsung Smart TV (Tizen 2015+) | Wi-Fi sama, port 8001/8002, setujui pairing | Didukung |
| LG Smart TV (webOS 2014+) | Wi-Fi sama, port 3000/3001, setujui pairing | Didukung |
| Android TV / Google TV | — | **Belum didukung** |

Catatan:

- **Roku:** aktifkan *Settings → System → Advanced → Control by mobile apps → Network access*.
- **Samsung:** saat pertama dipakai, TV menampilkan dialog izin; pilih **Allow**. Token disimpan agar tidak diminta ulang.
- **LG:** setujui permintaan koneksi di TV. Nyalakan opsi *Mobile TV On* bila ingin mencoba Wake-on-LAN.
- **Menyalakan TV dari kondisi mati** bergantung pada dukungan Wake-on-LAN dan MAC TV yang diketahui. Hub berusaha semampunya; ini bukan jaminan di semua model.
- TV lama tanpa API lokal (mis. TV IR) belum didukung.

## Konfigurasi

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `PORT` | `4100` | Port hub (HTTP + HTTPS). |
| `HOST` | `0.0.0.0` | Alamat bind. Pakai `127.0.0.1` bila hanya untuk komputer sendiri. |
| `DATA_DIR` | `./data` | Folder penyimpanan `devices.json` dan `certs/`. |
| `ALLOW_REMOTE` | – | Isi `1` untuk mematikan pembatasan akses jaringan lokal. |
| `DISCOVER_MS` | `6500` | Batas waktu pencarian TV (ms). |
| `HTTPS` | otomatis | `0` paksa HTTP, `1` paksa HTTPS (gagal bila sertifikat belum ada). |

Contoh:

```powershell
$env:PORT=8080; $env:DISCOVER_MS=9000; node server.js
```

[OpenSSL](https://www.openssl.org/) dibutuhkan oleh `tools/make-cert.js`. Di Windows, OpenSSL sudah termasuk dalam **Git for Windows**. Jika tidak ditemukan, set `OPENSSL` ke lokasi `openssl.exe`.

## Keamanan

- Hub **hanya menerima akses dari alamat IP lokal** (10.x, 172.16–31.x, 192.168.x, 127.x, 169.254.x). Permintaan yang datang lewat reverse proxy/tunnel dengan header `X-Forwarded-For`, `X-Real-IP`, atau `CF-Connecting-IP` juga ditolak.
- **Tidak ada autentikasi.** Siapa pun di Wi-Fi rumah yang tahu alamatnya bisa mengendalikan TV.
- `data/devices.json` berisi token pairing Samsung/LG. `data/certs/ca.key` adalah kunci CA — jangan dibagikan.
- Sertifikat lokal hanya untuk jaringan rumah. Jangan membuka hub ke internet publik. Bila benar-benar perlu, tambahkan lapisan keamanan sendiri — dan sadari bahwa `ALLOW_REMOTE=1` mematikan satu-satunya perlindungan bawaan.

## Data dan cadangan

Semua data ada di `data/`:

- `data/devices.json` — TV, preferensi, token pairing.
- `data/certs/` — sertifikat HTTPS lokal (jangan dibagikan).

Untuk mencadangkan: hentikan hub, lalu salin folder `data/`. Untuk memulai dari awal: hentikan hub dan hapus `data/devices.json` (sertifikat boleh tetap).

## Uji

Hub harus menyala untuk uji API:

```powershell
node tools/smoke-test.js
```

Uji ini memakai TV demo dan Roku palsu di `127.0.0.1:8060`, lalu membersihkan perangkat uji secara otomatis.

Uji klien WebSocket internal (Samsung/LG):

```powershell
node tools/ws-test.js
```

## Struktur proyek

```
saturemote/
├─ server.js                 # HTTP/HTTPS satu port, static file, header keamanan
├─ mulai-hub.bat             # peluncur Windows
├─ src/
│  ├─ api.js                 # REST API
│  ├─ config.js              # konfigurasi dari environment
│  ├─ store.js               # penyimpanan JSON
│  ├─ ws-client.js           # klien WebSocket tanpa dependensi
│  ├─ discovery.js           # SSDP + pindai port
│  ├─ ssdp.js                # pencarian UPnP
│  ├─ wol.js                 # Wake-on-LAN dan pindai port
│  ├─ util.js
│  └─ drivers/
│     ├─ roku.js             # Roku ECP
│     ├─ samsung.js          # Samsung Tizen WebSocket
│     ├─ lg.js               # LG webOS WebSocket
│     └─ demo.js             # TV simulasi
├─ public/
│  ├─ index.html
│  ├─ manifest.webmanifest
│  ├─ sw.js
│  ├─ css/styles.css
│  ├─ css/pasang.css
│  ├─ icons/                 # ikon PWA (dibuat oleh tools/make-icons.js)
│  └─ js/                    # app, api, ui, tv, devices, info
├─ tools/
│  ├─ make-icons.js
│  ├─ make-cert.js           # sertifikat HTTPS lokal
│  ├─ fake-roku.js
│  ├─ smoke-test.js
│  └─ ws-test.js
└─ data/                     # dibuat otomatis; devices.json + certs/
```

## API singkat

| Metode | Endpoint | Fungsi |
| --- | --- | --- |
| `GET` | `/api/health` | Status hub. |
| `GET` | `/api/state` | TV, preferensi, daftar driver, alamat hub. |
| `POST` | `/api/discover` | Cari TV di jaringan. |
| `POST` | `/api/preferences` | Simpan TV aktif dan tema. |
| `POST` | `/api/devices` | Tambah TV. |
| `PATCH`/`DELETE` | `/api/devices/:id` | Ubah nama/IP/MAC atau hapus. |
| `POST` | `/api/devices/:id/command` | Kirim tombol/aksi. |
| `POST` | `/api/devices/:id/test` | Uji koneksi. |
| `POST` | `/api/devices/:id/connect` | Pairing Samsung/LG. |
| `GET` | `/ca.crt` | Unduh sertifikat CA (untuk HP). |
| `GET` | `/pasang` | Panduan pasang di HP. |

## Pemecahan masalah

- **HP tidak bisa membuka alamat hub.** Pastikan satu Wi-Fi, dan izinkan Node.js di firewall Windows (Private network). Coba `http://<ip-hub>:4100`.
- **Muncul peringatan sertifikat di HTTPS.** Sertifikat CA belum diinstal/dipercaya di HP. Buka `http://<ip-hub>:4100/pasang` dan ulangi langkah instal CA.
- **Chrome hanya menawarkan "Buat pintasan".** Halaman masih HTTP, atau CA belum dipercaya. Buka `https://<ip-hub>:4100`.
- **Sertifikat tidak valid setelah IP berubah.** Jalankan `node tools/make-cert.js` lagi, lalu restart hub.
- **TV tidak ditemukan.** Nyalakan TV, sambungkan ke Wi-Fi yang sama, lalu tambah manual dengan IP TV. Roku perlu akses aplikasi mobile diaktifkan.
- **Samsung/LG gagal pairing.** Nyalakan TV, ulangi **Pasangkan**, dan setujui dialog di TV.
- **Tampilan lama masih muncul setelah update.** Naikkan `VERSION` di `public/sw.js`, lalu muat ulang aplikasi (atau hapus data situs di browser).
- **Port 4100 sudah dipakai.** Jalankan dengan `PORT` lain, misalnya `$env:PORT=4101; node server.js`.

## Batasan

- Android TV/Google TV belum didukung.
- Hub harus menyala selama aplikasi dipakai.
- Tanpa login; aplikasi dirancang untuk jaringan rumah yang tepercaya.
- Sertifikat lokal harus diinstal sekali di setiap HP yang ingin memasang aplikasi.
