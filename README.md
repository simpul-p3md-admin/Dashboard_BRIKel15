# Dashboard Pengawalan Pipeline

Prototipe dashboard ALP Kelompok 15 (P3MD Batch-1 · SBM ITB × PT BRI): memetakan jaringan distribusi anchor,
memeringkat calon nasabah yang paling layak didatangi, dan membagikannya ke kantor BRI yang berwenang.

**Lima rantai distribusi se-Indonesia** (K-022, K-026). Polanya sama untuk tiap nasabah korporasi yang
punya jaringan distribusi; yang berbeda hanya sebutan lapisan dan dari mana daftar aslinya diambil.
Nama anchor perusahaan sungguhan sebagai **ilustrasi**; seluruh jaringan di bawahnya angka contoh.

| Rantai | Lapisan 1 → 2 → 3 | Wilayah edar (contoh) | Daftar asli diambil dari |
|---|---|---|---|
| Pupuk Kujang | distributor → kios → petani | Jawa Barat, Banten | sumber umum |
| Semen Gresik | distributor → toko bangunan → pemborong | Jawa, Bali, NTB, Kalsel, Sulsel | anchor |
| Wings | distributor → grosir → warung | 23 provinsi | anchor |
| Astra Agro Lestari | koperasi → pengepul → petani plasma | Sumatera, Kalimantan, Sulawesi | anchor |
| Bio Farma | PBF → apotek → klinik | 17 provinsi | sebagian umum, sebagian anchor |

**Halaman direksi** (K-027) merangkum kelima rantai dalam satu halaman, dengan peta satelit yang bisa
diperbesar dari provinsi sampai desa. Batas provinsi dan kabupaten seluruh Indonesia dari geoBoundaries;
kecamatan dan desa hanya Pulau Jawa, dari data Kemendagri/BIG 2019–2020 yang disederhanakan (diolah dari
repositori depfr/WEBGISATGAS). Berkasnya di `web/peta/`, dibuat ulang dengan
`node tools/siapkan-peta.mjs <folder-unduhan>`. Alur lengkap: `../06_naskah/alur_aplikasi.md`.

Tidak ada integrasi ke sistem bank mana pun dan tidak ada data nasabah. **Seluruh isi basis data adalah data
contoh (seed).** Tampilannya mengikuti gaya Simpul P3MD: navy–emas, menu kiri di laptop, navigasi bawah di HP.

## Jalan di laptop

```
npm run seed      # sekali saja, atau saat tanggal seed sudah terlalu mundur
node server.mjs   # http://localhost:8080
```

Terminal mencetak PIN contoh; layar masuk juga menampilkannya saat dibuka dari localhost.

## Jalan di Cloudflare (Workers + D1)

Sekali saja, pertama kali:

```bash
npx wrangler login
```

```bash
npx wrangler d1 create dashboard-pipeline
```

Salin `database_id` yang dicetak ke `wrangler.toml`, lalu isi basis datanya dan tayangkan:

```bash
npx wrangler d1 execute dashboard-pipeline --remote --file=./schema.sql
```

```bash
npx wrangler d1 execute dashboard-pipeline --remote --file=./seed.sql
```

```bash
npx wrangler deploy
```

Hasilnya `https://dashboard-pipeline.<akun>.workers.dev`. Untuk mencoba lebih dulu tanpa menayangkan,
pakai `npm run d1:lokal` lalu `npx wrangler dev`.

**Daftar PIN sengaja ditampilkan di halaman masuk** supaya prototype ini bisa langsung dicoba siapa pun
yang diberi tautannya. Isinya seluruhnya data contoh dan tidak tersambung ke sistem mana pun.
Bila suatu saat dipakai dengan data sungguhan, kembalikan `fn.daftarPin.hanyaLokal = true` di
`src/api.mjs` dan ganti PIN di tabel `pengguna`:

```bash
npx wrangler d1 execute dashboard-pipeline --remote --command "UPDATE pengguna SET pin='123456' WHERE peran='ADMIN'"
```

## Peran dan PIN contoh

| PIN | Peran | Cakupan data |
|---|---|---|
| 417203 | `PRINCIPAL` | rantainya sendiri |
| 528614 | `RM_CB` | seluruh rantai |
| 630925 | `RO` | lima kota Jakarta |
| 741836 | `KEPALA_UNIT` | Unit Cempaka Putih |
| 852947 | `MANTRI` | pelaku yang ditugaskan kepadanya |
| 963158 | `RISK` | seluruh rantai, sebagian besar agregat |
| 174269 | `ADMIN` | semua + pengaturan ambang + jejak akses |

## Uji

```
node test/uji.mjs
```

106 pemeriksaan lewat HTTP, jadi bisa diarahkan ke mana saja: server lokal, `wrangler dev`, atau alamat
yang sudah tayang (`$env:API = "https://.../api"`). Isinya: matriks hak akses tiap peran, pemisahan
wilayah di lapisan kueri, **pemisahan rantai** (memanggil id pelaku dari rantai lain ditolak server),
tingkat agregat tanpa identitas, ambang yang tersimpan di basis data, jejak akses, dan keharusan tiap
layar memberi satu kalimat kesimpulan.

## Isi

| Berkas | Isi |
|---|---|
| `src/api.mjs` | seluruh fungsi API, matriks hak akses, rumus metrik. Tidak tahu basis datanya apa |
| `src/db-lokal.mjs` · `src/db-d1.mjs` | dua adapter basis data dengan antarmuka sama |
| `server.mjs` | server pengembangan lokal (`node:http` + `node:sqlite`) |
| `src/worker.mjs` | Cloudflare Worker: `/api` ke D1, sisanya ke Workers Assets |
| `schema.sql` · `seed.sql` | skema tujuh tabel inti + data contoh |
| `tools/buat-seed.mjs` | pembuat `seed.sql` |
| `web/` | tampilan: `index.html`, `gaya.css`, `js/NN-layar.js` |
| `test/uji.mjs` | uji hak akses dan perhitungan |

Kontrak API: `POST /api` dengan `{ "fn": "...", "args": [...], "token": "..." }` →
`{ "ok": true, "hasil": ... }` atau `{ "ok": false, "error": "..." }`.

## Layar

Tiap layar menjawab **satu** pertanyaan, diawali satu kalimat kesimpulan yang dihitung dari data,
lalu paling banyak tiga angka (K-023, arahan coach 16 November 2026).

| Layar | Isi | Keadaan data |
|---|---|---|
| Pilih rantai | kartu tiap rantai: lapisan, cakupan, kesiapan daftar pelaku | contoh |
| Lintas rantai | satu baris per rantai untuk pimpinan: rantai mana yang paling tertinggal | contoh |
| 0 · Ringkasan | bentuk rantai L0–L3, tiga angka pokok, indikator publik | contoh |
| A · Peta Ekosistem | sebaran titik, pohon rantai, cakupan pemetaan, kartu pelaku | contoh |
| B · Prioritas Kunjungan | peringkat prospek dari lama usaha, frekuensi, dan volume pembelian; penyaring volume; pembagian ke kantor cabang/unit | contoh |
| C · Validasi | donat hasil pencocokan, antrean peninjauan, putusan cocok/tidak cocok + alasan, status sudah/belum dikunjungi | contoh |
| D · Kebocoran | tangga alat transaksi; seluruh angkanya **menunggu akses data** | menunggu |
| E · Risiko | sinyal per lapisan, tekanan dari luar, indeks berantai | campuran |

## Aturan yang dipasang di kode

- **Tiga keadaan tampilan.** Angka seed bertanda `SIMULASI`. Field yang belum punya sumber tampil
  berarsir dengan tulisan "menunggu akses data", tidak diisi angka dan tidak disembunyikan.
- **Pemisahan rantai bersifat keras.** Sama seperti pembatasan wilayah: rantai yang sedang dibuka
  tersimpan di sesi dan dipasang sebagai subkueri. Memanggil id pelaku dari rantai lain ditolak server,
  dan peran yang `lingkup_rantai`-nya diisi tidak bisa berpindah ke rantai di luar daftarnya.
- **Skor dinormalkan per lapisan dan per rantai.** Satu distributor tidak diadu dengan satu kios, dan
  kios pupuk tidak diadu dengan toko bangunan.
- **Indeks berantai tidak dihitung sebagian.** Tiga dari empat komponennya bersumber internal dan belum ada
  aksesnya, jadi meterannya kosong dan komponennya dirinci apa adanya.
- **Pembatasan wilayah bersifat keras.** Lingkup peran dipasang sebagai subkueri di dalam SQL, bukan daftar id
  yang disaring belakangan. Memanggil `pelaku` atau `rujukanDetail` dengan id di luar lingkup ditolak server.
- **"tidak" berarti tidak ada di API.** Modul yang tidak boleh dilihat suatu peran hilang dari menu dan
  pemanggilan langsungnya ditolak.
- **Ambang dan bobot tidak dipaku di kode.** Semuanya di tabel `pengaturan`, bisa diubah ADMIN lewat layar
  Pengaturan; layar yang memakainya menampilkan label "usulan, belum dikalibrasi".
- **Jejak akses.** Setiap pembukaan layar beridentitas pelaku dicatat ke `jejak_akses`.
- **Setiap angka bisa ditelusuri.** Indikator publik punya baris di `indikator_publik` lengkap dengan judul
  sumber, URL, dan tanggal akses; sisanya dihitung dari basis data.

## Yang sengaja tidak dibangun

Penarikan dari sistem inti bank, penyimpanan identitas pribadi nasabah, pembukaan nilai transaksi pelaku
kepada principal, ekspor massal data pelaku, dan angka apa pun yang ditulis langsung di kode tampilan
(brief bagian 9).

## Catatan untuk tahap berikutnya

- Tanggal di `seed.sql` relatif terhadap hari pembuatannya, jadi umur rujukan ikut menua. Jalankan
  `npm run seed` lagi sebelum demo kalau angkanya sudah terasa aneh, lalu isi ulang D1.
- Angka indikator publik berlabel `[contoh]`; perbarui dari BI dan BPS sebelum dipakai di presentasi.
- Lingkup `PRINCIPAL` memakai join tiga tingkat karena rantainya dipatok empat lapisan. Kalau nanti ada
  lapisan kelima, join di `src/api.mjs` harus ditambah.
- Lima pertanyaan terbuka di brief bagian 11 belum terjawab. Yang paling berpengaruh ke layar: tenggat
  kunjungan yang benar-benar berlaku (sekarang 10 hari, usulan tim) dan siapa yang mengisi status pipeline.
