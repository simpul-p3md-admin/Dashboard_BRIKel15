/* Membuat seed.sql berisi DATA CONTOH. Jalankan ulang bila tanggalnya sudah terlalu mundur:
     node tools/buat-seed.mjs
   Rantai mengikuti keterangan RO Jakarta (12 Nov 2026):
     Pupuk Kujang (anchor) -> PUD -> PPTS -> petani/kelompok tani
   Mutu prospek (lama usaha, frekuensi, volume, nilai) TIDAK tersedia di sumber publik;
   semuanya karangan dan ditandai [contoh] di layar. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const AKAR = fileURLToPath(new URL('..', import.meta.url));
const baris = [];
const v = (x) => x === null || x === undefined ? 'NULL' : typeof x === 'number' ? String(x) : `'${String(x).replace(/'/g, "''")}'`;
const ins = (tabel, kolom, nilai) => baris.push(`INSERT INTO ${tabel} (${kolom.join(',')}) VALUES (${nilai.map(v).join(',')});`);

function acak(benih) { let s = benih >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const r = acak(2611);
const pilih = (a) => a[Math.floor(r() * a.length)];
const antara = (a, b) => a + r() * (b - a);
const bulat = (a, b) => Math.floor(antara(a, b + 1));
const hariLalu = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const hariIni = new Date().toISOString().slice(0, 10);

/* Koridor jaringan Pupuk Kujang di Jawa Barat (keputusan Rafi, 16 Nov 2026).
   Bukan Jabodetabek: anchor berkantor di Cikampek, Karawang, dan alokasi pupuk
   bersubsidi terbit per kabupaten sehingga sebaran kios bisa ditelusuri.
   kode BPS, kabupaten, BRI Unit, lat, lng, kantor cabang */
const WILAYAH = [
  ['3215', 'Kabupaten Karawang', 'Unit Cilamaya', -6.258, 107.496, 'KC Karawang'],
  ['3215', 'Kabupaten Karawang', 'Unit Tempuran', -6.265, 107.432, 'KC Karawang'],
  ['3215', 'Kabupaten Karawang', 'Unit Jatisari', -6.364, 107.455, 'KC Karawang'],
  ['3215', 'Kabupaten Karawang', 'Unit Rawamerta', -6.277, 107.368, 'KC Karawang'],
  ['3213', 'Kabupaten Subang', 'Unit Pagaden', -6.459, 107.709, 'KC Subang'],
  ['3213', 'Kabupaten Subang', 'Unit Ciasem', -6.330, 107.692, 'KC Subang'],
  ['3213', 'Kabupaten Subang', 'Unit Pamanukan', -6.282, 107.812, 'KC Subang'],
  ['3214', 'Kabupaten Purwakarta', 'Unit Plered', -6.608, 107.432, 'KC Purwakarta'],
  ['3214', 'Kabupaten Purwakarta', 'Unit Campaka', -6.509, 107.449, 'KC Purwakarta'],
  ['3212', 'Kabupaten Indramayu', 'Unit Jatibarang', -6.474, 108.300, 'KC Indramayu'],
  ['3212', 'Kabupaten Indramayu', 'Unit Haurgeulis', -6.465, 107.939, 'KC Indramayu'],
  ['3216', 'Kabupaten Bekasi', 'Unit Cikarang', -6.305, 107.172, 'KC Cikarang'],
  ['3209', 'Kabupaten Cirebon', 'Unit Palimanan', -6.705, 108.431, 'KC Cirebon'],
  ['3211', 'Kabupaten Sumedang', 'Unit Tanjungsari', -6.903, 107.800, 'KC Sumedang'],
];

/* Petugas lapangan pada data contoh. Nama dibuat fiktif; salah satunya dipakai
   sebagai pengguna peran MANTRI supaya lingkupnya terisi. */
const MANTRI = ['Pengguna Mantri (contoh)', 'Petugas Lapangan 2 (contoh)', 'Petugas Lapangan 3 (contoh)',
  'Petugas Lapangan 4 (contoh)', 'Petugas Lapangan 5 (contoh)'];
const HARGA_PER_TON = 2250000;   // harga acuan contoh, dipakai menghitung nilai pembelian

const KOLOM_PELAKU = ['id_pelaku', 'lapisan', 'nama_badan_usaha', 'nib_atau_npwp', 'alamat', 'lat', 'lng',
  'kode_wilayah', 'kabupaten_kota', 'induk_pelaku', 'unit_bri_terdekat', 'status_nasabah_bri',
  'dasar_pemrosesan', 'tanggal_pembaruan_data', 'tahun_berdiri', 'frekuensi_pembelian',
  'volume_pembelian_ton', 'nilai_pembelian_rp', 'kantor_penanganan', 'sudah_dikunjungi'];

function baruPelaku(o) {
  const volume = o.volume === null ? null : Math.round(o.volume * 10) / 10;
  ins('pelaku', KOLOM_PELAKU, [
    o.id, o.lapisan, o.nama,
    o.lapisan === 'L3' ? null : `NIB ${8100000000 + bulat(0, 8999999)}`,
    `Jl. ${pilih(['Raya Industri', 'Pahlawan', 'Melati', 'Kenanga', 'Raya Bakti', 'Pasar Baru'])} No. ${bulat(1, 90)}, ${o.w[1]}`,
    +(o.w[3] + (r() - .5) * .08).toFixed(5), +(o.w[4] + (r() - .5) * .08).toFixed(5),
    o.w[0], o.w[1], o.induk, o.w[2], o.status, o.dasar, hariLalu(o.umurData),
    o.tahun, o.frekuensi === null ? null : Math.round(o.frekuensi * 10) / 10,
    volume, volume === null ? null : Math.round(volume * HARGA_PER_TON),
    o.kantor, o.dikunjungi ? 1 : 0,
  ]);
}

baris.push('-- DATA CONTOH Dashboard Pengawalan Pipeline. Dibuat ' + hariIni + ' oleh tools/buat-seed.mjs.');
baris.push('-- Rantai: Pupuk Kujang -> PUD -> PPTS -> petani (keterangan RO Jakarta, 12 Nov 2026).');
baris.push('-- Tidak memuat data nasabah. Semua nama, angka, lama usaha, dan volume adalah karangan.');

const W = WILAYAH;

/* ---------- L0 · anchor ---------- */
baruPelaku({
  id: 'A0', lapisan: 'L0', nama: 'PT Pupuk Kujang (contoh)', w: W[0], induk: null, status: 'simpanan',
  umurData: 3, dasar: 'kontrak_kerja_sama', tahun: 1975, frekuensi: null, volume: null,
  kantor: 'Corporate Banking', dikunjungi: true,
});
const KANTOR_RO = 'RO pilot · Komersial';

/* ---------- L1 · PUD (Pelaku Usaha Distribusi) — ±20 menurut keterangan RO ---------- */
const NAMA_PUD = ['Tani Makmur Sejahtera', 'Sarana Agro Perkasa', 'Mitra Subur Abadi', 'Nusa Tani Lestari',
  'Karya Bumi Agung', 'Panen Jaya Utama', 'Agro Mandiri Perkasa', 'Sumber Tani Nusantara',
  'Bumi Hijau Sentosa', 'Cipta Tani Mandiri', 'Harapan Agro Sejahtera', 'Dharma Tani Perkasa',
  'Sinar Agro Nusantara', 'Griya Tani Makmur', 'Barokah Agro Lestari', 'Wira Tani Sentosa',
  'Jaya Agro Persada', 'Tunas Subur Mandiri', 'Pertiwi Agro Utama', 'Lumbung Tani Jaya'];
const PUD = [];
NAMA_PUD.forEach((n, i) => {
  const id = `PUD-${String(i + 1).padStart(2, '0')}`;
  const w = W[i % W.length];
  baruPelaku({
    id, lapisan: 'L1', nama: `PT ${n}`, w, induk: 'A0',
    status: r() < .7 ? 'simpanan' : 'belum', umurData: bulat(3, 70), dasar: 'kontrak_kerja_sama',
    tahun: bulat(1994, 2019), frekuensi: antara(4, 26), volume: antara(180, 2400),
    kantor: KANTOR_RO, dikunjungi: r() < .45,
  });
  PUD.push({ id, w, nama: `PT ${n}` });
});

/* ---------- L2 · PPTS (Penerima Pupuk pada Titik Serah) ---------- */
const NAMA_PTS = ['Kios Tani', 'UD Sumber Tani', 'Toko Subur Jaya', 'Kios Harapan Tani', 'UD Pupuk Berkah',
  'Kios Mitra Tani', 'Toko Sinar Tani', 'UD Agro Lestari', 'Kios Rejeki Tani', 'Toko Panen Raya',
  'UD Tani Sejahtera', 'Kios Sumber Rejeki'];
/* Jumlah PPTS dipatok tepat 142 supaya sama dengan angka di deck dan laporan. */
const TARGET_PPTS = 142;
const jatah = PUD.map(() => bulat(4, 11));
let selisihPts = TARGET_PPTS - jatah.reduce((a, b) => a + b, 0);
for (let i = 0; selisihPts !== 0; i = (i + 1) % jatah.length) {
  const arah = selisihPts > 0 ? 1 : -1;
  if (jatah[i] + arah >= 2) { jatah[i] += arah; selisihPts -= arah; }
}

const PPTS = []; let nPts = 0;
for (const [iPud, p] of PUD.entries()) {
  const jml = jatah[iPud];
  for (let i = 0; i < jml; i++) {
    const w = r() < .72 ? p.w : W[bulat(0, W.length - 1)];
    const id = `PPTS-${String(++nPts).padStart(3, '0')}`;
    baruPelaku({
      id, lapisan: 'L2', nama: `${pilih(NAMA_PTS)} ${nPts}`, w, induk: p.id,
      status: r() < .4 ? 'simpanan' : r() < .12 ? 'pinjaman' : 'belum',
      umurData: bulat(5, 110), dasar: 'persetujuan_pemilik_usaha',
      tahun: bulat(2004, 2024), frekuensi: antara(1, 12), volume: antara(4, 95),
      kantor: w[5], dikunjungi: r() < .3,
    });
    PPTS.push({ id, w });
  }
}

/* ---------- L3 · petani dan kelompok tani (jaringan hilir, potensi mikro & BRILink) ---------- */
const NAMA_TANI = ['Kelompok Tani Sri Rejeki', 'Poktan Sumber Makmur', 'Kelompok Tani Tunas Harapan',
  'Poktan Karya Bakti', 'Kelompok Tani Mekar Jaya', 'Poktan Sido Rukun', 'Kelompok Tani Bina Usaha',
  'Poktan Harapan Mulya'];
const TANI = []; let nTani = 0;
for (const p of PPTS) {
  const jml = bulat(0, 2);
  for (let i = 0; i < jml; i++) {
    const id = `TANI-${String(++nTani).padStart(3, '0')}`;
    baruPelaku({
      id, lapisan: 'L3', nama: `${pilih(NAMA_TANI)} ${nTani}`, w: p.w, induk: p.id,
      status: r() < .3 ? 'simpanan' : r() < .1 ? 'pinjaman' : 'belum',
      umurData: bulat(5, 130), dasar: 'persetujuan_pemilik_usaha',
      tahun: bulat(2008, 2025), frekuensi: antara(0.5, 4), volume: antara(0.4, 6),
      kantor: p.w[2], dikunjungi: r() < .18,
    });
    TANI.push({ id, w: p.w });
  }
}

/* ---------- daftar resmi principal (seed; daftar asli belum tersedia) ---------- */
for (const p of PUD) ins('daftar_resmi_principal', ['nama_badan_usaha', 'lapisan', 'induk', 'berlaku_sejak'],
  [p.nama, 'L1', 'PT Pupuk Kujang (contoh)', hariLalu(380)]);

/* ---------- rujukan: riwayat perjalanan, bukan lagi layar utama ---------- */
const KOLOM_RUJUKAN = ['id_rujukan', 'id_pelaku', 'unit_penerima', 'nama_mantri_penanggung_jawab', 'tanggal_dirujuk',
  'tanggal_diterima_unit', 'tanggal_dikunjungi', 'tanggal_rekening_dibuka', 'tanggal_jadi_debitur', 'plafon_disetujui', 'alasan_keluar'];
const KOLOM_TAHAP = ['id_rujukan', 'dari', 'ke', 'waktu', 'oleh', 'catatan'];
const KOLOM_KUNJUNGAN = ['id_rujukan', 'tanggal', 'oleh', 'hasil_kunjungan', 'catatan', 'catatan_lapangan_risiko'];

const kandidat = [...PPTS, ...TANI.slice(0, 40)];
let nr = 0;
for (const p of kandidat) {
  if (r() < .55) continue;
  const id = `R-${String(++nr).padStart(3, '0')}`;
  const umur = bulat(1, 70);
  const mantri = pilih(MANTRI);
  const tgl = hariLalu(umur);
  const maju = r();
  let diterima = null, dikunjungi = null, rekening = null, debitur = null, plafon = null, keluar = null;
  if (umur > 2 && maju > .2) diterima = hariLalu(Math.max(0, umur - bulat(1, 3)));
  if (diterima && umur > 6 && maju > .45) dikunjungi = hariLalu(Math.max(0, umur - bulat(4, 10)));
  if (dikunjungi && maju > .68) rekening = hariLalu(Math.max(0, umur - bulat(10, 18)));
  if (rekening && maju > .87) { debitur = hariLalu(Math.max(0, umur - bulat(18, 28))); plafon = bulat(10, 50) * 1e6; }
  if (!dikunjungi && maju < .12) keluar = r() < .5 ? 'menolak' : 'tidak_layak';
  ins('rujukan', KOLOM_RUJUKAN, [id, p.id, p.w[2], mantri, tgl, diterima, dikunjungi, rekening, debitur, plafon, keluar]);

  ins('riwayat_tahap', KOLOM_TAHAP, [id, null, 'dirujuk', tgl + 'T08:00:00', 'seed', 'masuk dari daftar jaringan anchor']);
  if (diterima) ins('riwayat_tahap', KOLOM_TAHAP, [id, 'dirujuk', 'diterima_unit', diterima + 'T09:00:00', p.w[2], null]);
  if (dikunjungi) {
    ins('riwayat_tahap', KOLOM_TAHAP, [id, 'diterima_unit', 'dikunjungi', dikunjungi + 'T13:00:00', mantri, null]);
    ins('kunjungan', KOLOM_KUNJUNGAN, [id, dikunjungi, mantri, r() < .8 ? 'bertemu_pemilik' : 'bertemu_pegawai',
      'Kunjungan pertama, data usaha dicocokkan.', r() < .18 ? 'stok menipis, penjualan turun sejak musim lalu' : null]);
  }
  if (rekening) ins('riwayat_tahap', KOLOM_TAHAP, [id, 'dikunjungi', 'rekening_dibuka', rekening + 'T10:00:00', p.w[2], null]);
  if (debitur) ins('riwayat_tahap', KOLOM_TAHAP, [id, 'rekening_dibuka', 'debitur', debitur + 'T10:30:00', p.w[2], `plafon ${plafon}`]);
  if (keluar) ins('riwayat_tahap', KOLOM_TAHAP, [id, 'dirujuk', 'keluar', hariLalu(Math.max(0, umur - 5)) + 'T11:00:00', p.w[2], keluar]);
}

/* ---------- validasi ---------- */
const ALASAN = ['bukan jaringan resmi anchor', 'usaha tidak aktif lagi', 'alamat tidak ditemukan',
  'skala usaha tidak sesuai segmen', 'pemilik menolak didata'];
const KOLOM_VALIDASI = ['id_validasi', 'id_pelaku', 'klaim_pelaku', 'skor_kemiripan_nama', 'hasil_cocok',
  'bukti_pendukung', 'status_izin_publik', 'tanggal_validasi', 'diputuskan_oleh', 'alasan_tidak_cocok'];
let nv = 0;
for (const p of [...PUD, ...PPTS]) {
  if (r() < .3) continue;
  const skor = bulat(40, 99);
  const hasil = skor >= 90 ? 'cocok' : skor >= 70 ? 'perlu_ditinjau' : 'tidak_cocok';
  const diputus = hasil === 'perlu_ditinjau' && r() < .5 ? null : 'sistem (seed)';
  ins('validasi', KOLOM_VALIDASI, [`V-${String(++nv).padStart(3, '0')}`, p.id,
    `Mengaku ${p.id.startsWith('PUD') ? 'PUD resmi' : 'PPTS resmi di bawah PUD'} jaringan PT Pupuk Kujang`,
    skor, hasil, r() < .5 ? 'foto papan nama' : null, r() < .3 ? 'izin_terdaftar' : null,
    hariLalu(bulat(0, 60)) + 'T09:00:00', diputus,
    hasil === 'tidak_cocok' && diputus ? pilih(ALASAN) : null]);
}

/* ---------- sinyal risiko: hanya sumber publik yang boleh terisi ---------- */
const KOLOM_SINYAL = ['id_pelaku', 'jenis', 'nilai', 'aktif_sejak', 'sumber', 'keterangan'];
for (const p of PPTS) if (r() < .12) ins('sinyal_risiko', KOLOM_SINYAL, [p.id, 'catatan_lapangan', null, hariLalu(bulat(0, 40)), 'publik', 'catatan mantri: penjualan turun']);
for (const p of PUD) if (r() < .2) ins('sinyal_risiko', KOLOM_SINYAL, [p.id, 'stok_lambat', null, hariLalu(bulat(0, 50)), 'publik', 'perputaran stok melambat']);
ins('sinyal_risiko', KOLOM_SINYAL, [null, 'tekanan_sektor', 38, hariLalu(12), 'publik', 'Indeks Keyakinan Konsumen turun dibanding bulan sebelumnya']);
ins('sinyal_risiko', KOLOM_SINYAL, [null, 'tekanan_sektor', 24, hariLalu(20), 'publik', 'Penjualan eceran melambat pada kelompok terkait pertanian']);

/* ---------- indikator publik ---------- */
const KOLOM_IND = ['kode', 'nama', 'nilai', 'satuan', 'periode', 'arah', 'sumber_judul', 'sumber_url', 'tanggal_akses', 'keadaan'];
const BI_SK = 'https://www.bi.go.id/id/publikasi/laporan/Default.aspx?id=survei-konsumen';
const BI_SPE = 'https://www.bi.go.id/id/publikasi/laporan/Default.aspx?id=survei-penjualan-eceran';
const BPS = 'https://www.bps.go.id/id/pressrelease';
ins('indikator_publik', KOLOM_IND, ['ikk', 'Indeks Keyakinan Konsumen', 117.2, 'indeks', 'Sep 2026', 'turun', 'Survei Konsumen Bank Indonesia', BI_SK, hariIni, 'contoh']);
ins('indikator_publik', KOLOM_IND, ['penjualan_eceran', 'Indeks Penjualan Riil', 2.1, '% yoy', 'Sep 2026', 'turun', 'Survei Penjualan Eceran Bank Indonesia', BI_SPE, hariIni, 'contoh']);
ins('indikator_publik', KOLOM_IND, ['pdb_pertanian', 'PDB sektor pertanian', 1.4, '% yoy', 'Tw III 2026', 'turun', 'Berita Resmi Statistik BPS', BPS, hariIni, 'contoh']);
ins('indikator_publik', KOLOM_IND, ['nilai_tukar_petani', 'Nilai Tukar Petani', 108.6, 'indeks', 'Sep 2026', 'naik', 'Berita Resmi Statistik BPS', BPS, hariIni, 'contoh']);

/* ---------- pengguna contoh ---------- */
const KOLOM_USER = ['id_pengguna', 'nama', 'jabatan', 'peran', 'pin', 'lingkup_wilayah', 'lingkup_unit', 'lingkup_principal'];
/* Nama pengguna sengaja dibuat jelas-jelas fiktif supaya tidak tertukar dengan orang sungguhan. */
const wilayahRo = [...new Set(W.map(w => w[1]))].slice(0, 5).join('|');
ins('pengguna', KOLOM_USER, ['u-principal', 'Pengguna Anchor (contoh)', 'Perwakilan anchor', 'PRINCIPAL', '417203', null, null, 'A0']);
ins('pengguna', KOLOM_USER, ['u-rmcb', 'Pengguna RM CB (contoh)', 'RM Corporate Banking', 'RM_CB', '528614', null, null, null]);
ins('pengguna', KOLOM_USER, ['u-ro', 'Pengguna RO (contoh)', 'RO pilot', 'RO', '630925', wilayahRo, null, null]);
ins('pengguna', KOLOM_USER, ['u-kaunit', 'Pengguna Kepala Unit (contoh)', 'Kepala Unit Cilamaya', 'KEPALA_UNIT', '741836', null, 'Unit Cilamaya', null]);
ins('pengguna', KOLOM_USER, ['u-mantri', 'Pengguna Mantri (contoh)', 'Mantri Unit Cilamaya', 'MANTRI', '852947', null, 'Unit Cilamaya', null]);
ins('pengguna', KOLOM_USER, ['u-risk', 'Pengguna Risk (contoh)', 'Pengelola risiko', 'RISK', '963158', null, null, null]);
ins('pengguna', KOLOM_USER, ['u-admin', 'Admin Dashboard (contoh)', 'Pengelola dashboard', 'ADMIN', '174269', null, null, null]);

/* ---------- ambang & bobot: USULAN TIM, BELUM DIKALIBRASI ---------- */
const KOLOM_ATUR = ['kunci', 'nilai', 'label', 'kelompok', 'satuan'];
const PENGATURAN = [
  ['bobot_lama_usaha', '0.2', 'Bobot lama usaha pada skor prioritas', 'prioritas', 'bobot'],
  ['bobot_frekuensi', '0.3', 'Bobot frekuensi pembelian pada skor prioritas', 'prioritas', 'bobot'],
  ['bobot_volume', '0.5', 'Bobot volume pembelian pada skor prioritas', 'prioritas', 'bobot'],
  ['acuan_lama_usaha', '15', 'Lama usaha yang dianggap nilai penuh', 'prioritas', 'tahun'],
  ['prioritas_hijau', '70', 'Skor prioritas: prospek utama di atas', 'prioritas', 'skor 0–100'],
  ['prioritas_kuning', '40', 'Skor prioritas: layak ditinjau di atas', 'prioritas', 'skor 0–100'],
  ['harga_pupuk_per_ton', String(HARGA_PER_TON), 'Harga acuan untuk menghitung nilai pembelian', 'prioritas', 'rupiah/ton'],
  ['ambang_cocok', '90', 'Skor kemiripan minimal untuk "cocok"', 'validasi', 'skor 0–100'],
  ['ambang_tinjau', '70', 'Skor kemiripan minimal untuk "perlu ditinjau"', 'validasi', 'skor 0–100'],
  ['tenggat_kunjungan', '10', 'Tenggat kunjungan setelah prospek dibagikan ke kantor', 'pipeline', 'hari'],
  ['batas_mangkrak', '30', 'Umur prospek yang disebut mangkrak', 'pipeline', 'hari'],
  ['cakupan_hijau', '80', 'Cakupan pemetaan hijau', 'peta', '%'],
  ['cakupan_kuning', '50', 'Cakupan pemetaan kuning', 'peta', '%'],
  ['kesegaran_hijau', '30', 'Kesegaran data hijau', 'peta', 'hari'],
  ['kesegaran_kuning', '90', 'Kesegaran data kuning', 'peta', 'hari'],
  ['porsi_bri_hijau', '70', 'Porsi kanal BRI hijau', 'kebocoran', '%'],
  ['porsi_bri_kuning', '40', 'Porsi kanal BRI kuning', 'kebocoran', '%'],
  ['sinyal_hijau', '5', 'Sinyal per lapisan hijau di bawah', 'risiko', '%'],
  ['sinyal_kuning', '15', 'Sinyal per lapisan kuning di bawah', 'risiko', '%'],
  ['konsentrasi_hijau', '25', 'Konsentrasi eksposur PUD hijau di bawah', 'risiko', '%'],
  ['konsentrasi_kuning', '40', 'Konsentrasi eksposur PUD kuning di bawah', 'risiko', '%'],
  ['berantai_hijau', '30', 'Indeks berantai hijau di bawah', 'risiko', '0–100'],
  ['berantai_kuning', '60', 'Indeks berantai kuning di bawah', 'risiko', '0–100'],
  ['bobot_tunggakan_l3', '0.4', 'Bobot tunggakan petani pada indeks berantai', 'risiko', 'bobot'],
  ['bobot_tunggakan_l2', '0.3', 'Bobot tunggakan PPTS pada indeks berantai', 'risiko', 'bobot'],
  ['bobot_transaksi_l1', '0.2', 'Bobot penurunan transaksi PUD', 'risiko', 'bobot'],
  ['bobot_tekanan_sektor', '0.1', 'Bobot tekanan sektor', 'risiko', 'bobot'],
  ['pelaku_didaftarkan_principal', String(1 + 20 + Math.round(nPts * 1.25) + Math.round(nTani * 1.3)),
    'Jumlah pelaku yang didaftarkan anchor', 'peta', 'pelaku'],
];
for (const p of PENGATURAN) baris.push(
  `INSERT OR IGNORE INTO pengaturan (kunci,nilai,label,kelompok,satuan) VALUES (${p.map(v).join(',')});`);

writeFileSync(join(AKAR, 'seed.sql'), baris.join('\n') + '\n', 'utf8');
console.log(`seed.sql dibuat: ${baris.length} pernyataan · 1 anchor · ${PUD.length} PUD · ${nPts} PPTS · ${nTani} kelompok tani · ${nr} riwayat rujukan · ${nv} validasi`);
