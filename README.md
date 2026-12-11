# SatuRemote

Remote **TV dan AC** untuk HP dalam satu aplikasi. Bisa dipasang seperti aplikasi biasa (PWA) dan dipakai dari jaringan Wi-Fi rumah, tanpa akun dan tanpa cloud.

SatuRemote terdiri dari dua bagian:

1. **Hub** — server Node.js kecil yang menyala di komputer/Raspberry Pi. Hub yang berbicara ke TV dan Broadlink.
2. **Aplikasi di HP** — tampilan remote yang dibuka dari browser HP, lalu ditambahkan ke layar utama.

Tidak ada `npm install`, tidak ada proses build, dan tidak ada dependensi pihak ketiga. Semua memakai modul bawaan Node dan JavaScript browser.

## Fitur

- Remote **Roku**, **Samsung Tizen**, dan **LG webOS** lewat Wi-Fi lokal.
- Remote **AC** lewat **Broadlink RM** (IR) — kode direkam dari remote AC asli.
- Pencarian perangkat otomatis (SSDP, broadcast Broadlink, dan pindai port subnet).
- Tambah perangkat manual dengan IP (dan MAC untuk Broadlink).
- Peta kode AC per kombinasi **mode + suhu + kipas**, plus tombol tambahan seperti Swing/Turbo.
- Ekspor/impor kode AC untuk mencadangkan atau memindahkan profil ke hub lain.
- Mode **demo** (TV dan AC simulasi) untuk mencoba tampilan tanpa hardware.
- Tema terang/gelap, tampilan ramah HP, dan bisa dipasang sebagai PWA.
- Data tersimpan lokal di `data/devices.json`.

## Persyaratan

- **Node.js 18.17 atau lebih baru** (disarankan Node 20/22/24).
- HP dan hub berada di **jaringan Wi-Fi yang sama**.
- Untuk AC: **Broadlink RM** yang sudah tersambung ke Wi-Fi (disiapkan lewat aplikasi Broadlink resmi).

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
  Lokal    : http://localhost:4100
  Jaringan : http://192.168.2.11:4100

  Buka alamat Jaringan dari HP, lalu "Tambahkan ke Layar Utama".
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

## Buka sebagai web app (WAP)

SatuRemote adalah **aplikasi web (WAP)** — tidak perlu unduh APK. Cukup ketik alamat hub di browser HP, atau buka tab **Info** lalu **scan kode QR "Buka di HP"** dari kamera HP. Selama hub menyala dan HP satu Wi-Fi, aplikasi langsung bisa dipakai.

## Memasang di HP (PWA, opsional)

1. Pastikan HP membuka alamat **Jaringan** hub (bukan `localhost`).
2. **Android (Chrome/Edge):** menu ⋮ → **Tambahkan ke layar utama** / **Instal aplikasi**.
3. **iPhone/iPad (Safari):** tombol Bagikan → **Tambahkan ke Layar Utama**.

Aplikasi tetap berjalan lewat HTTP lokal. Service worker (cache offline penuh) baru aktif pada HTTPS/`localhost`; tanpa HTTPS pun pintasan di layar utama tetap bisa dibuka dan dipakai selama hub menyala.

> Jika ingin HTTPS dari HP, cara termudah adalah tunnel Cloudflare. **Namun jangan membuka hub ke internet.** SatuRemote tidak punya login; siapa pun yang bisa membuka alamatnya dapat mengendalikan TV/AC. Lihat bagian [Keamanan](#keamanan).

## Cara pakai

### Menambah TV

1. Buka tab **TV** → **Tambah TV**.
2. Pilih **Cari otomatis** (pindai Wi-Fi), **Isi alamat manual**, atau **Coba mode demo**.
3. Setelah perangkat ditambahkan, tekan tombol remote. Untuk Samsung/LG, setujui dialog izin yang muncul di layar TV.

### Menambah AC (Broadlink)

1. Buka tab **AC** → **Tambah AC**.
2. Pilih **AC via Broadlink**, lalu isi IP dan MAC Broadlink. Gunakan **Cari otomatis** agar MAC terisi sendiri.
3. Rekam kode dari remote AC asli:
   - Atur remote asli ke mode/suhu/kipas yang diinginkan.
   - Arahkan remote ke Broadlink (± 20 cm).
   - Di aplikasi, atur mode/suhu/kipas yang sama, lalu tekan **Rekam** dan tekan tombol apa saja di remote asli.
   - Ulangi untuk setiap kombinasi yang biasa dipakai.
4. Rekam juga kode **Mematikan AC** (tekan tombol power di remote asli saat diminta).
5. Tombol seperti **Swing** atau **Turbo** bisa direkam lewat **Tombol tambahan → Rekam**.

Remote AC mengirim satu frame "keadaan penuh" setiap tombol ditekan. Karena itu setiap kombinasi mode+suhu+kipas punya kode sendiri. Bila kode untuk kombinasi tertentu belum ada, aplikasi akan menawarkan untuk merekamnya (HTTP `409 NEED_LEARN`).

Saat AC sudah mati, mengubah suhu/mode/kipas hanya menyimpan target berikutnya dan **tidak** memancarkan IR. Sinyal baru dikirim saat AC dinyalakan atau dimatikan.

## Dukungan perangkat

| Perangkat | Kebutuhan | Status |
| --- | --- | --- |
| Roku TV / TCL Roku / Hisense Roku | Wi-Fi sama, port 8060 | Didukung |
| Samsung Smart TV (Tizen 2015+) | Wi-Fi sama, port 8001/8002, setujui pairing | Didukung |
| LG Smart TV (webOS 2014+) | Wi-Fi sama, port 3000/3001, setujui pairing | Didukung |
| AC semua merek | **Broadlink RM** (RM4 Mini/Pro, RM Mini/Pro) | Didukung lewat IR |
| Android TV / Google TV | — | **Belum didukung** |

Catatan:

- **Roku:** aktifkan *Settings → System → Advanced → Control by mobile apps → Network access*.
- **Samsung:** saat pertama dipakai, TV menampilkan dialog izin; pilih **Allow**. Token disimpan agar tidak diminta ulang.
- **LG:** setujui permintaan koneksi di TV. Nyalakan opsi *Mobile TV On* bila ingin mencoba Wake-on-LAN.
- **Menyalakan TV dari kondisi mati** bergantung pada dukungan Wake-on-LAN dan MAC TV yang diketahui. Hub berusaha semampunya; ini bukan jaminan di semua model.
- TV lama tanpa API lokal tetap bisa dikendalikan **hanya jika** dipasangi pemancar IR (mis. Broadlink); driver TV IR belum disertakan.

## Konfigurasi

| Variabel | Default | Keterangan |
| --- | --- | --- |
| `PORT` | `4100` | Port HTTP hub. |
| `HOST` | `0.0.0.0` | Alamat bind. Pakai `127.0.0.1` bila hanya untuk komputer sendiri. |
| `DATA_DIR` | `./data` | Folder penyimpanan `devices.json`. |
| `ALLOW_REMOTE` | – | Isi `1` untuk mematikan pembatasan akses jaringan lokal. |
| `DISCOVER_MS` | `6500` | Batas waktu pencarian perangkat (ms). |
| `LEARN_MS` | `30000` | Batas waktu merekam satu kode IR (ms). |

Contoh:

```powershell
$env:PORT=8080; $env:LEARN_MS=45000; node server.js
```

## Keamanan

- Hub **hanya menerima akses dari alamat IP lokal** (10.x, 172.16–31.x, 192.168.x, 127.x, 169.254.x). Permintaan yang datang lewat reverse proxy/tunnel dengan header `X-Forwarded-For`, `X-Real-IP`, atau `CF-Connecting-IP` juga ditolak.
- **Tidak ada autentikasi.** Siapa pun di Wi-Fi rumah yang tahu alamatnya bisa mengendalikan perangkat.
- `data/devices.json` berisi token pairing Samsung/LG dan kode IR. Jangan dibagikan.
- Jangan membuka hub ke internet publik. Bila benar-benar perlu (misalnya lewat Cloudflare Tunnel), tambahkan lapisan keamanan sendiri — dan sadari bahwa `ALLOW_REMOTE=1` mematikan satu-satunya perlindungan bawaan.

## Data dan cadangan

Semua data ada di:

- `data/devices.json` — perangkat, preferensi, token pairing, kode IR.

Untuk mencadangkan: hentikan hub, lalu salin folder `data/`. Untuk memulai dari awal: hentikan hub dan hapus `data/devices.json`.

Kode IR AC juga bisa diekspor per perangkat dari tab **AC → Kode tersimpan → ikon unduh**, dan diimpor kembali di hub lain.

## Uji

Hub harus menyala untuk uji API:

```powershell
node tools/smoke-test.js
```

Uji ini memakai perangkat demo dan Roku palsu di `127.0.0.1:8060`, lalu membersihkan perangkat uji secara otomatis.

Uji klien WebSocket internal (Samsung/LG):

```powershell
node tools/ws-test.js
```

## Struktur proyek

```
saturemote/
├─ server.js                 # HTTP server, static file, header keamanan
├─ mulai-hub.bat             # peluncur Windows
├─ src/
│  ├─ api.js                 # REST API + manajer perekaman kode
│  ├─ config.js              # konfigurasi dari environment
│  ├─ store.js               # penyimpanan JSON
│  ├─ ws-client.js           # klien WebSocket tanpa dependensi
│  ├─ discovery.js           # SSDP + Broadlink + pindai port
│  ├─ ssdp.js                # pencarian UPnP
│  ├─ wol.js                 # Wake-on-LAN dan pindai port
│  ├─ util.js
│  └─ drivers/
│     ├─ roku.js             # Roku ECP
│     ├─ samsung.js          # Samsung Tizen WebSocket
│     ├─ lg.js               # LG webOS WebSocket
│     ├─ broadlink.js        # protokol UDP + AES Broadlink
│     ├─ ac-broadlink.js     # peta kode AC
│     └─ demo.js             # perangkat simulasi
├─ public/
│  ├─ index.html
│  ├─ manifest.webmanifest
│  ├─ sw.js
│  ├─ css/styles.css
│  ├─ icons/                 # ikon PWA (dibuat oleh tools/make-icons.js)
│  └─ js/                    # app, api, ui, tv, ac, devices, info
├─ tools/
│  ├─ make-icons.js
│  ├─ fake-roku.js
│  ├─ smoke-test.js
│  └─ ws-test.js
└─ data/                     # dibuat otomatis; berisi devices.json
```

## API singkat

| Metode | Endpoint | Fungsi |
| --- | --- | --- |
| `GET` | `/api/health` | Status hub. |
| `GET` | `/api/state` | Perangkat, preferensi, daftar driver. |
| `POST` | `/api/discover` | Cari perangkat di jaringan. |
| `POST` | `/api/preferences` | Simpan TV/AC aktif dan tema. |
| `POST` | `/api/devices` | Tambah perangkat. |
| `PATCH`/`DELETE` | `/api/devices/:id` | Ubah nama/IP/MAC atau hapus. |
| `POST` | `/api/devices/:id/command` | Kirim tombol/aksi. |
| `POST` | `/api/devices/:id/test` | Uji koneksi. |
| `POST` | `/api/devices/:id/connect` | Pairing Samsung/LG. |
| `POST`/`GET`/`DELETE` | `/api/devices/:id/learn` | Mulai/lihat/batalkan rekam IR. |
| `GET` | `/api/devices/:id/export` | Unduh kode AC. |
| `POST` | `/api/devices/:id/import` | Impor kode AC. |
| `DELETE` | `/api/devices/:id/codes?key=...` | Hapus satu kode AC. |

## Pemecahan masalah

- **HP tidak bisa membuka alamat hub.** Pastikan satu Wi-Fi, dan izinkan Node.js di firewall Windows (Private network). Coba juga `http://<ip-hub>:4100`.
- **TV tidak ditemukan.** Nyalakan TV, sambungkan ke Wi-Fi yang sama, lalu tambah manual dengan IP TV. Roku perlu akses aplikasi mobile diaktifkan.
- **Samsung/LG gagal pairing.** Nyalakan TV, ulangi **Pasangkan**, dan setujui dialog di TV. Untuk Samsung, cek juga IP di menu jaringan TV.
- **Broadlink tidak ditemukan.** Pastikan Broadlink sudah diatur lewat aplikasi resmi dan berada di Wi-Fi 2,4 GHz yang sama. Isi IP + MAC manual bila perlu.
- **Kode AC tidak berfungsi.** Rekam ulang dari remote asli pada kombinasi yang sama; arahkan remote dekat ke Broadlink dan tekan tombol dengan mantap.
- **Tampilan lama masih muncul setelah update.** Naikkan `VERSION` di `public/sw.js`, lalu muat ulang aplikasi (atau hapus data situs di browser).
- **Port 4100 sudah dipakai.** Jalankan dengan `PORT` lain, misalnya `$env:PORT=4101; node server.js`.

## Batasan

- Browser di HP tidak bisa memancarkan IR; AC wajib lewat Broadlink.
- Android TV/Google TV belum didukung.
- Kode IR berbeda untuk setiap model AC — tidak ada database kode universal.
- Hub harus menyala selama aplikasi dipakai.
- Tanpa login; aplikasi dirancang untuk jaringan rumah yang tepercaya.
