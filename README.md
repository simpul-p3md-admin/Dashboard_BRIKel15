# Dashboard Pengawalan Pipeline

Prototipe dashboard ALP Kelompok 15 (P3MD Batch-1 · SBM ITB × PT BRI): memetakan jaringan distribusi anchor,
memeringkat calon nasabah yang paling layak didatangi, dan membagikannya ke kantor BRI yang berwenang.

Rantai mengikuti keterangan RO Jakarta (12 November 2026):
**Pupuk Kujang (anchor) → PUD (Pelaku Usaha Distribusi) → PPTS (Penerima Pupuk pada Titik Serah) → petani**.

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

**Daftar PIN sengaja ditampilkan di halaman masuk** supaya purwarupa ini bisa langsung dicoba siapa pun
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

51 pemeriksaan lewat HTTP, jadi bisa diarahkan ke mana saja: server lokal, `wrangler dev`, atau alamat
yang sudah tayang (`$env:API = "https://.../api"`). Isinya: matriks hak akses tiap peran, pemisahan
wilayah di lapisan kueri, tingkat agregat tanpa identitas, ambang yang tersimpan di basis data, jejak
akses, dan aturan tahap pipeline.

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

## Enam layar

| Layar | Isi | Keadaan data |
|---|---|---|
| 0 · Ringkasan | rantai L0–L3, rujukan aktif, lampu lima modul, indikator publik | contoh |
| A · Peta Ekosistem | sebaran titik, pohon rantai, cakupan pemetaan, kartu pelaku | contoh |
| B · Prioritas Kunjungan | peringkat prospek dari lama usaha, frekuensi, dan volume pembelian; penyaring volume; pembagian ke kantor cabang/unit | contoh |
| C · Validasi | donat hasil pencocokan, antrean peninjauan, putusan cocok/tidak cocok + alasan, status sudah/belum dikunjungi | contoh |
| D · Kebocoran | tangga alat transaksi; seluruh angkanya **menunggu akses data** | menunggu |
| E · Risiko | sinyal per lapisan, tekanan dari luar, indeks berantai | campuran |

## Aturan yang dipasang di kode

- **Tiga keadaan tampilan.** Angka seed selalu bertanda `[contoh]`. Field yang belum punya sumber tampil
  berarsir dengan tulisan "menunggu akses data", tidak diisi angka dan tidak disembunyikan.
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
