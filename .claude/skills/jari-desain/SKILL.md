---
name: jari-desain
description: Aturan anti "AI slop" untuk JARI Dashboard (prototipe ALP Kelompok 15) — pola yang dilarang (visual, isi dashboard, bahasa, aksesibilitas, tata letak HP, komentar kode), prinsip layar JARI, dan laporan pemeriksaan akhir berbukti. Pakai setiap kali membuat atau mengubah layar, grafik, tabel, teks yang tampil, panduan PDF, atau tangkapan layar untuk deck/laporan JARI.
---

# Desain JARI: tanpa AI slop

JARI dibaca dua jenis orang: **pimpinan di laptop** (RM CB, kantor wilayah, Risk, Admin) dan **pelaksana di HP** (Mantri, Kepala Unit, RM Cabang, Pimpinan Cabang). Keduanya bankir yang sibuk dan curiga pada angka. Layar harus terasa seperti alat kerja internal bank yang jujur, bukan demo startup.

Ukuran sederhananya: **kalau sebuah elemen dihapus dan tidak ada yang kehilangan informasi atau aksi, hapus.**

Dua tingkat aturan:
- **Mutlak** (kejujuran data, fungsi, aksesibilitas): tanpa pengecualian.
- **Perlu alasan** (hiasan, warna, gerak): boleh bila alasannya bisa disebut dalam satu kalimat dan ditulis di pesan commit/PR. "Supaya lebih hidup" bukan alasan.

## 1. Pola yang dilarang

### Kejujuran data (mutlak)
- Angka yang ditulis langsung di kode tampilan. Setiap angka dihitung dari basis data atau punya baris di `indikator_publik` dengan sumber, URL, dan tanggal akses.
- Mengisi field yang belum punya sumber. Tiga keadaan saja: **angka contoh** (pita di atas), **dari sumber umum** (dengan sumber), **menunggu akses data** (berarsir, tidak disembunyikan).
- Menghitung indeks atau persentase dari sebagian komponen, lalu menampilkannya seolah utuh.
- Menyebut anchor sebagai nasabah BRI, atau menampilkan data yang terkesan diambil dari sistem bank (BRISPOT, SLIK) padahal angka contoh.
- Tanda "naik 12%", panah tren, atau sparkline tanpa data deret waktu yang benar-benar ada.

### Isi dashboard
- Kartu KPI hanya karena "dashboard biasanya begitu". Tiap layar: **satu kalimat kesimpulan** yang dihitung dari data, lalu **paling banyak tiga angka** (K-023).
- Judul kosong seperti "Ringkasan", "Ikhtisar", "Insight", "Analitik". Judul menyebut pertanyaannya: "Rantai mana yang paling banyak belum didatangi".
- Grafik tanpa pertanyaan, grafik donat/pai untuk lebih dari empat bagian, speedometer, peta panas tanpa skala.
- Tabel dengan urutan kolom bawaan (Nama · Status · Tanggal · Aksi). Kolom yang dipakai untuk memutuskan (nilai prioritas, lewat tenggat, potensi rupiah) diletakkan di depan.
- Istilah teknis di layar pengguna: pipeline, breakdown, PUBLIK/PROKSI/SIMULASI, kode peran (RM_CB), kode lapisan (L1). Pakai bahasa sehari-hari yang sudah dibakukan di `src/api.mjs` (`NAMA_PERAN`, `infoLapisan`). PUD/PPTS hanya untuk rantai Pupuk Kujang (K-041).

### Visual (perlu alasan)
- Gradien ungu–biru/pelangi, efek kaca, cahaya neon, teks bergradien. Pengecualian yang sudah ada: panel peta di layar masuk (latar peta jaringan).
- Bayangan tebal di kartu. JARI memakai garis setipis rambut `--garis`; bayangan hanya untuk yang mengambang.
- Kartu di dalam kartu; semua di tengah layar; sudut membulat besar di mana-mana.
- Emoji sebagai ikon, ikon ✨/🚀, ikon "AI", ilustrasi generik, foto stok.
- Warna sebagai hiasan. Navy = merek dan aksi, emas = **satu** titik sorot per layar, hijau/kuning/merah = status. Titik bulat atau garis kiri berwarna hanya untuk keadaan nyata.
- Lebih dari satu tombol utama per layar.
- Animasi memantul, berdenyut, angka berputar.
- **Mengecilkan huruf demi kesan "rapat".** Skala yang disetujui (16 Nov 2026): isi 14,5px, judul layar 26px, angka sorotan 28px, menu 14,5px dengan ikon 19px; di HP isi 15px. Jangan turun dari skala ini.

### Bahasa
- Kata iklan dan kata kosong: "seamless", "powerful", "revolusioner", "real-time" (bila tidak), "berbasis AI", "insight mendalam", "dalam satu klik".
- Kata pengisi: "Silakan", "dalam rangka", "perlu diketahui bahwa", "adapun", "guna".
- Kata benda dari kata kerja dan pasif tanpa pelaku: "melakukan penilaian" → "menilai"; "telah dilakukan penyimpanan" → "Tersimpan". "Berhasil" dibuang bila hasilnya jelas.
- Tanda seru, pujian, penutup basa-basi, KALIMAT KAPITAL untuk menekankan.
- Tanda pisah panjang (—) sebagai gaya kalimat. Pakai titik atau koma; "·" untuk memisah data. Tanda — **boleh** sebagai isi sel kosong.
- Teks yang menjelaskan cara kerja sistem. Katakan hasilnya.
- **(Mutlak)** Pesan gagal tanpa langkah lanjut ("Terjadi kesalahan"). Sebut apa yang terjadi dan apa yang bisa dilakukan.
- Di deck, laporan, dan panduan untuk BRI/SBM ITB: jangan menyebut AI, Claude, atau alat pembuatnya.

### Aksesibilitas (mutlak)
- **Kontras diukur**: `node tools/kontras.mjs` atau `node tools/kontras.mjs <warna> <latar>`. Teks ≥4,5:1, teks besar/ikon/garis fokus ≥3:1. Jangan menulis warna abu baru di CSS; pakai `--redup` (keterangan) atau `--samar` (keterangan kedua), keduanya sudah lolos di putih dan `--hover`.
- **Status tidak boleh hanya warna**: lampu hijau/kuning/merah selalu disertai kata.
- **Yang bisa diklik harus bisa dipakai keyboard.** Utamakan `<button>`/`<a>`. Baris tabel `tr.klik` dan kartu `.nd` wajib `tabindex="0"`; Enter/Spasi sudah ditangani di `00-inti.js`. Tombol ikon tanpa teks wajib `aria-label`.
- Setiap isian punya label yang terlihat; placeholder bukan label.
- Toast `#toast` sudah `aria-live`; pesan baru yang muncul tanpa pindah layar juga diumumkan.
- Fokus keyboard terlihat (`:focus-visible` di akhir `gaya.css`); jangan `outline:none` tanpa pengganti. Gerak menghormati `prefers-reduced-motion`.

### Tata letak HP (mutlak, untuk layar pelaksana)
- Target sentuh ≥44px dan tidak berdempetan (jarak ≥8px).
- Tidak ada gulir ke samping di lebar 390px; tabel lebar dibungkus wadah gulir sendiri.
- Isi tidak tertutup navigasi bawah `.bnav` atau keyboard; tombol Simpan di lembar kunjungan tetap terjangkau.
- Tidak ada informasi yang hanya muncul saat hover (`title=`, tooltip peta); sediakan lewat ketukan.
- Isian `font-size` ≥16px di HP supaya iOS tidak memperbesar halaman.

### Komentar kode
- Banner hiasan, komentar yang mengulang kode, TODO tanpa langkah. Komentar menjelaskan **kenapa**: keputusan (sebut nomor K-xxx), batasan data, jebakan.
- Rapikan hanya bagian yang sedang diubah, bukan massal.

## 2. Proses kerja

1. **Pahami** siapa pemakainya (peran), di perangkat apa, dan keputusan apa yang diambil di layar itu.
2. **Usulkan dulu** urutan blok dari atas ke bawah. Bila ada pilihan nyata, beri 2 opsi dan satu rekomendasi. Tunggu "gas" dari Rafi.
3. **Bangun** dengan pola layar yang sudah ada (`web/js/NN-layar.js`), token di `:root` `web/gaya.css`.
4. **Lihat hasilnya**: `node server.mjs` → http://localhost:8080, cek di laptop dan lebar HP 390px dengan peran pimpinan dan pelaksana.
5. **Isi laporan di bagian 3**, lalu `node test/uji.mjs` (server lokal harus jalan).
6. **Merapikan yang sudah ada**: daftar temuan bernomor dengan berkas:baris; ubah hanya nomor yang disetujui.

## 3. Laporan pemeriksaan akhir

Tempel di pesan commit atau deskripsi PR. **Setiap butir dengan bukti satu baris**; "lolos" tanpa bukti dihitung belum diperiksa.

```
Pemeriksaan desain JARI
- [lolos/belum] Tidak ada angka karangan; tiap angka baru punya sumber atau dihitung · bukti: …
- [lolos/belum] Satu kalimat kesimpulan, ≤3 angka, judul menyebut pertanyaan · bukti: …
- [lolos/belum] Tidak ada pola bagian 1 · bukti: …
- [lolos/belum] Kontras pasangan baru diukur · bukti: hasil tools/kontras.mjs
- [lolos/belum] Bisa dipakai keyboard (button/a atau tabindex), tombol ikon ber-aria-label · bukti: …
- [lolos/belum] HP 390px: tanpa gulir samping, target ≥44px · bukti: tangkapan layar
- [lolos/belum] Keadaan kosong, memuat, gagal, dan "menunggu akses data" dirancang · bukti: teks yang tampil
- [lolos/belum] Teks lolos uji bahasa (tanpa —, !, "Silakan", istilah teknis) · bukti: …
- [lolos/belum] node test/uji.mjs lulus · bukti: jumlah lulus
```

Uji bahasa untuk setiap kalimat: "Apakah kalimat ini memberi tahu sesuatu atau meminta sesuatu?" Kalau tidak, hapus.

---
Sebagian aturan diadaptasi dari antislop (github.com/miqdadbadjuber/anti-slop, lisensi MIT), disesuaikan dengan bahasa Indonesia dan keputusan JARI.
