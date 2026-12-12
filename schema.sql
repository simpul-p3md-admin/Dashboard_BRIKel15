-- Skema Dashboard Pengawalan Pipeline. Mengikuti Brief Teknis Dashboard v1 bagian 4.
-- Dipakai untuk basis data lokal (node:sqlite) maupun Cloudflare D1.

-- Rantai distribusi yang bisa dipilih pengguna. Satu baris = satu nasabah korporasi
-- beserta jaringan distribusinya. Nama lapisan disimpan di sini karena berbeda tiap
-- sektor: kios pupuk, toko bangunan, grosir, pengepul, apotek.
CREATE TABLE IF NOT EXISTS rantai (
  id_rantai TEXT PRIMARY KEY,
  nama TEXT NOT NULL,                 -- nama rantai yang dibaca pengguna
  anchor TEXT NOT NULL,               -- nasabah korporasi di pucuk rantai
  sektor TEXT NOT NULL,
  urutan INTEGER NOT NULL DEFAULT 0,
  kode_l1 TEXT NOT NULL, nama_l1 TEXT NOT NULL, kantor_l1 TEXT NOT NULL,
  kode_l2 TEXT NOT NULL, nama_l2 TEXT NOT NULL, kantor_l2 TEXT NOT NULL,
  kode_l3 TEXT NOT NULL, nama_l3 TEXT NOT NULL, kantor_l3 TEXT NOT NULL,
  -- terbuka  : daftar pelakunya bisa diambil dari sumber publik
  -- sebagian : sebagian lapisan sudah ada daftarnya
  -- menunggu : kerangkanya siap, daftarnya harus diminta ke anchor
  status_data TEXT NOT NULL CHECK (status_data IN ('terbuka','sebagian','menunggu')),
  sumber_data TEXT NOT NULL,
  satuan_volume TEXT NOT NULL DEFAULT 'ton',   -- satuan volume pembelian, beda tiap sektor
  pelaku_didaftarkan INTEGER,         -- jumlah menurut anchor, pembagi cakupan pemetaan
  catatan TEXT
);

CREATE TABLE IF NOT EXISTS pelaku (
  id_pelaku TEXT PRIMARY KEY,
  id_rantai TEXT NOT NULL REFERENCES rantai(id_rantai),
  lapisan TEXT NOT NULL CHECK (lapisan IN ('L0','L1','L2','L3')),
  nama_badan_usaha TEXT NOT NULL,
  nib_atau_npwp TEXT,
  alamat TEXT,
  lat REAL, lng REAL,
  kode_wilayah TEXT NOT NULL,
  kabupaten_kota TEXT NOT NULL,
  provinsi TEXT NOT NULL,
  induk_pelaku TEXT REFERENCES pelaku(id_pelaku),
  unit_bri_terdekat TEXT,
  status_nasabah_bri TEXT CHECK (status_nasabah_bri IN ('belum','simpanan','pinjaman')),
  dasar_pemrosesan TEXT NOT NULL,
  tanggal_pembaruan_data TEXT NOT NULL,
  -- Mutu prospek (arahan RO Jakarta 12 Nov 2026). Tidak tersedia di sumber publik:
  -- seluruhnya data contoh, ditandai [contoh] di layar.
  tahun_berdiri INTEGER,
  frekuensi_pembelian REAL,        -- kali per bulan
  volume_pembelian_ton REAL,       -- ton per bulan
  nilai_pembelian_rp REAL,         -- rupiah per bulan
  kantor_penanganan TEXT,          -- kantor BRI yang berwenang menggarap
  sudah_dikunjungi INTEGER NOT NULL DEFAULT 0,
  -- Asal baris dan ketepatan titiknya (fitur tambah data, 17 Nov 2026).
  --   sumber_masuk : NULL = data contoh, 'daftar_anchor' = unggahan RM CB, 'temuan_lapangan' = Mantri
  --   lokasi       : NULL = titik contoh, 'perkiraan' = diacak di dalam kabupaten, 'gps' = ditandai di tempat,
  --                  'manual' = koordinat yang ditempel petugas dari Google Maps (masukan Mantri, 12 Des 2026)
  sumber_masuk TEXT, lokasi TEXT, dimasukkan_oleh TEXT, dimasukkan TEXT,
  -- Wilayah kerja (mentoring 17 Nov 2026): kecamatan menentukan unit pemiliknya.
  kecamatan TEXT,
  -- Asal nilai potensi (mentoring 17 Nov): 'anchor' = dari daftar anchor, 'klaim' = dari lapangan,
  -- belum diverifikasi (nilai_pembelian_rp masih NULL), 'terverifikasi' = sudah dicek tim di atas.
  asal_nilai TEXT NOT NULL DEFAULT 'anchor', nilai_klaim_rp REAL, diverifikasi_oleh TEXT, diverifikasi TEXT,
  catatan_verifikasi TEXT,
  -- Potensi CASA (simpanan) dan potensi pinjaman dalam rupiah (mentoring 4, 9 Des 2026). Boleh kosong.
  -- Diisi petugas atau pihak yang mendelegasikan, atau ikut berkas daftar anchor dari RM CB.
  potensi_casa_rp REAL, potensi_pinjaman_rp REAL, potensi_oleh TEXT, potensi_waktu TEXT
);
CREATE INDEX IF NOT EXISTS idx_pelaku_rantai ON pelaku(id_rantai);
CREATE INDEX IF NOT EXISTS idx_pelaku_provinsi ON pelaku(provinsi);
CREATE INDEX IF NOT EXISTS idx_pelaku_lapisan ON pelaku(lapisan);
CREATE INDEX IF NOT EXISTS idx_pelaku_wilayah ON pelaku(kabupaten_kota);
CREATE INDEX IF NOT EXISTS idx_pelaku_unit ON pelaku(unit_bri_terdekat);
CREATE INDEX IF NOT EXISTS idx_pelaku_induk ON pelaku(induk_pelaku);

CREATE TABLE IF NOT EXISTS rujukan (
  id_rujukan TEXT PRIMARY KEY,
  id_pelaku TEXT NOT NULL REFERENCES pelaku(id_pelaku),
  unit_penerima TEXT NOT NULL,
  nama_mantri_penanggung_jawab TEXT,
  tanggal_dirujuk TEXT NOT NULL,
  tanggal_diterima_unit TEXT,
  tanggal_dikunjungi TEXT,
  tanggal_rekening_dibuka TEXT,
  tanggal_jadi_debitur TEXT,
  plafon_disetujui REAL,
  alasan_keluar TEXT CHECK (alasan_keluar IN ('tidak_layak','menolak'))
);
CREATE INDEX IF NOT EXISTS idx_rujukan_pelaku ON rujukan(id_pelaku);
CREATE INDEX IF NOT EXISTS idx_rujukan_mantri ON rujukan(nama_mantri_penanggung_jawab);

CREATE TABLE IF NOT EXISTS kunjungan (
  id_kunjungan INTEGER PRIMARY KEY AUTOINCREMENT,
  id_rujukan TEXT NOT NULL REFERENCES rujukan(id_rujukan),
  tanggal TEXT NOT NULL,
  oleh TEXT NOT NULL,
  hasil_kunjungan TEXT NOT NULL,
  catatan TEXT,
  catatan_lapangan_risiko TEXT
);
CREATE INDEX IF NOT EXISTS idx_kunjungan_rujukan ON kunjungan(id_rujukan);

CREATE TABLE IF NOT EXISTS riwayat_tahap (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_rujukan TEXT NOT NULL REFERENCES rujukan(id_rujukan),
  dari TEXT, ke TEXT NOT NULL, waktu TEXT NOT NULL, oleh TEXT NOT NULL, catatan TEXT
);
CREATE INDEX IF NOT EXISTS idx_riwayat_rujukan ON riwayat_tahap(id_rujukan);

CREATE TABLE IF NOT EXISTS daftar_resmi_principal (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_rantai TEXT NOT NULL REFERENCES rantai(id_rantai),
  nama_badan_usaha TEXT NOT NULL,
  lapisan TEXT NOT NULL,
  induk TEXT,
  berlaku_sejak TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS validasi (
  id_validasi TEXT PRIMARY KEY,
  id_pelaku TEXT NOT NULL REFERENCES pelaku(id_pelaku),
  klaim_pelaku TEXT NOT NULL,
  skor_kemiripan_nama INTEGER NOT NULL,
  hasil_cocok TEXT NOT NULL CHECK (hasil_cocok IN ('cocok','perlu_ditinjau','tidak_cocok')),
  bukti_pendukung TEXT,
  status_izin_publik TEXT,
  tanggal_validasi TEXT NOT NULL,
  diputuskan_oleh TEXT,
  alasan_tidak_cocok TEXT          -- diisi unit kerja saat menandai tidak cocok
);
CREATE INDEX IF NOT EXISTS idx_validasi_pelaku ON validasi(id_pelaku);

CREATE TABLE IF NOT EXISTS transaksi_bulanan (
  id_pelaku TEXT NOT NULL REFERENCES pelaku(id_pelaku),
  periode TEXT NOT NULL,
  nilai_transaksi_lewat_bri REAL,
  nilai_transaksi_total_rantai REAL,
  kanal_dipakai TEXT,
  saldo_mengendap REAL,
  PRIMARY KEY (id_pelaku, periode)
);

CREATE TABLE IF NOT EXISTS sinyal_risiko (
  id_sinyal INTEGER PRIMARY KEY AUTOINCREMENT,
  id_pelaku TEXT REFERENCES pelaku(id_pelaku),
  jenis TEXT NOT NULL,
  nilai REAL,
  aktif_sejak TEXT NOT NULL,
  sumber TEXT NOT NULL CHECK (sumber IN ('internal','publik')),
  keterangan TEXT,
  -- Catatan per nasabah hanya ditulis tim Risk (mentoring 4, 9 Des 2026), bukan Mantri atau RM.
  oleh TEXT, dicatat TEXT
);
CREATE INDEX IF NOT EXISTS idx_sinyal_pelaku ON sinyal_risiko(id_pelaku);

-- Riwayat telat bayar (keputusan Rafi, 18 Nov 2026: pengganti kolektibilitas). Diunggah berkala oleh
-- pengelola risiko dari laporan internal; JARI tidak tersambung ke sistem inti BRI (arahan mentor
-- 17 Nov). Dua periode supaya yang memburuk terlihat. Di prototype seluruhnya ANGKA CONTOH.
CREATE TABLE IF NOT EXISTS riwayat_bayar (
  id_pelaku TEXT NOT NULL REFERENCES pelaku(id_pelaku),
  periode TEXT NOT NULL,              -- 'YYYY-MM'
  hari_telat INTEGER NOT NULL,        -- 0 = tepat waktu
  sisa_pinjaman_rp REAL,
  diunggah TEXT, diunggah_oleh TEXT,
  PRIMARY KEY (id_pelaku, periode)
);

-- Penilaian layak atau tidak layak oleh petugas sesudah kunjungan, lalu diperiksa silang pemutus
-- (mentoring 17 Nov 2026). Satu penilaian terakhir per usaha.
CREATE TABLE IF NOT EXISTS penilaian (
  id_pelaku TEXT PRIMARY KEY REFERENCES pelaku(id_pelaku),
  layak INTEGER NOT NULL,             -- 1 layak, 0 tidak layak
  alasan TEXT,                        -- wajib bila tidak layak
  oleh TEXT NOT NULL, waktu TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'menunggu' CHECK (status IN ('menunggu','disahkan','cek_ulang','diubah')),
  pemutus TEXT, waktu_putus TEXT, catatan_pemutus TEXT,
  layak_awal INTEGER                  -- penilaian petugas sebelum diubah pemutus
);

-- Wilayah kerja: setiap kecamatan (atau kabupaten bila kecamatannya tidak diketahui) dimiliki satu
-- unit, supaya dua unit atau cabang tidak sama-sama mengambil, atau sama-sama menghindari.
CREATE TABLE IF NOT EXISTS wilayah_kerja (
  kabupaten_kota TEXT NOT NULL, kecamatan TEXT NOT NULL DEFAULT '',
  nama_unit TEXT NOT NULL REFERENCES unit_bri(nama_unit),
  diubah TEXT, diubah_oleh TEXT,
  PRIMARY KEY (kabupaten_kota, kecamatan)
);

CREATE TABLE IF NOT EXISTS indikator_publik (
  kode TEXT PRIMARY KEY,
  nama TEXT NOT NULL,
  nilai REAL NOT NULL,
  satuan TEXT NOT NULL,
  periode TEXT NOT NULL,
  arah TEXT,
  sumber_judul TEXT NOT NULL,
  sumber_url TEXT NOT NULL,
  tanggal_akses TEXT NOT NULL,
  keadaan TEXT NOT NULL DEFAULT 'contoh'
);

CREATE TABLE IF NOT EXISTS jejak_akses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  waktu TEXT NOT NULL, pengguna TEXT NOT NULL, peran TEXT NOT NULL,
  layar TEXT NOT NULL, id_pelaku_terlihat TEXT, jumlah INTEGER NOT NULL DEFAULT 0
);

-- Unit kerja BRI beserta kantor cabangnya. Calon nasabah baru diserahkan ke unit terdekat.
-- Ditambah Admin (fitur tambah data, 17 Nov 2026).
CREATE TABLE IF NOT EXISTS unit_bri (
  nama_unit TEXT PRIMARY KEY, kantor_cabang TEXT NOT NULL, kode_wilayah TEXT,
  kabupaten_kota TEXT NOT NULL, provinsi TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
  dibuat_oleh TEXT
);

CREATE TABLE IF NOT EXISTS pengguna (
  id_pengguna TEXT PRIMARY KEY,
  nama TEXT NOT NULL, jabatan TEXT NOT NULL, peran TEXT NOT NULL, pin TEXT NOT NULL,
  lingkup_wilayah TEXT, lingkup_unit TEXT, lingkup_principal TEXT,
  lingkup_rantai TEXT,                -- daftar id_rantai dipisah "|"; kosong berarti semua
  lingkup_cabang TEXT,                -- untuk Pimpinan Cabang dan RM cabang, mis. 'KC Karawang'
  -- Akses terkendali (mentoring 17 Nov): akun bisa dinonaktifkan dan punya masa berlaku.
  aktif INTEGER NOT NULL DEFAULT 1, berlaku_sampai TEXT, alasan_nonaktif TEXT,
  terakhir_masuk TEXT, dibuat TEXT,
  tampil_masuk INTEGER NOT NULL DEFAULT 0   -- tampil di daftar PIN contoh halaman masuk
);
CREATE INDEX IF NOT EXISTS idx_pengguna_pin ON pengguna(pin);

CREATE TABLE IF NOT EXISTS sesi (
  token TEXT PRIMARY KEY, id_pengguna TEXT NOT NULL, dibuat TEXT NOT NULL,
  rantai_aktif TEXT REFERENCES rantai(id_rantai)
);

-- Foto bukti kunjungan: satu foto terakhir per usaha, JPEG yang sudah dikecilkan di HP,
-- disimpan sebagai teks base64. Tanpa lokasi GPS (keputusan Rafi, 16 Nov 2026).
CREATE TABLE IF NOT EXISTS foto_kunjungan (
  id_pelaku TEXT PRIMARY KEY REFERENCES pelaku(id_pelaku),
  data TEXT NOT NULL, diambil TEXT NOT NULL, oleh TEXT NOT NULL
);

-- Tebakan PIN yang salah, per alamat, untuk membatasi percobaan (audit putaran 2).
CREATE TABLE IF NOT EXISTS percobaan_masuk (
  id INTEGER PRIMARY KEY AUTOINCREMENT, ip TEXT NOT NULL, waktu TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_percobaan_ip ON percobaan_masuk(ip, waktu);

CREATE TABLE IF NOT EXISTS pengaturan (
  kunci TEXT PRIMARY KEY, nilai TEXT NOT NULL, label TEXT NOT NULL,
  kelompok TEXT NOT NULL, satuan TEXT, catatan TEXT
);

-- Masukan Mantri (12 Des 2026). Tiga tabel baru, tanpa mengubah tabel lama, supaya schema.sql bisa
-- dijalankan ulang di basis data yang sudah berisi tanpa menghapus data.

-- Tanggal paling lambat dikunjungi yang diisi Kepala Unit atau Pimpinan Cabang saat menugaskan.
-- Tanpa baris di sini, jatuh tempo = tanggal ditugaskan ke orang + tenggat_kunjungan di pengaturan.
CREATE TABLE IF NOT EXISTS target_kunjungan (
  id_rujukan TEXT PRIMARY KEY REFERENCES rujukan(id_rujukan),
  tanggal TEXT NOT NULL, oleh TEXT NOT NULL, waktu TEXT NOT NULL
);

-- Calon nasabah yang tidak bisa dikunjungi lagi (pindah ke luar wilayah, meninggal, usaha tutup).
-- Petugas mengusulkan, Kepala Unit atau Pimpinan Cabang mengesahkan. Selama menunggu, tidak dihitung
-- terlambat; sesudah disahkan, keluar dari daftar kunjungan dan peta wilayah. Bisa dibuka lagi.
CREATE TABLE IF NOT EXISTS penutupan (
  id_pelaku TEXT PRIMARY KEY REFERENCES pelaku(id_pelaku),
  alasan TEXT NOT NULL, catatan TEXT, oleh TEXT NOT NULL, waktu TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('menunggu','disahkan','ditolak','dibuka')),
  pemutus TEXT, waktu_putus TEXT, catatan_pemutus TEXT
);

-- Riwayat perubahan data usaha dari lapangan: alamat, nama, titik lokasi, penutupan.
CREATE TABLE IF NOT EXISTS riwayat_data (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  id_pelaku TEXT NOT NULL REFERENCES pelaku(id_pelaku),
  kolom TEXT NOT NULL, dari TEXT, ke TEXT, waktu TEXT NOT NULL, oleh TEXT NOT NULL, catatan TEXT
);
CREATE INDEX IF NOT EXISTS idx_riwayat_data_pelaku ON riwayat_data(id_pelaku);
