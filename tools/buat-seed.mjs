/* Membuat seed.sql berisi DATA CONTOH. Jalankan ulang bila tanggalnya sudah terlalu mundur:
     node tools/buat-seed.mjs
   Tanggal di seed bersifat relatif terhadap hari pembuatan, jadi umur rujukan ikut menua. */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const AKAR = fileURLToPath(new URL('..', import.meta.url));
const baris = [];
const v = (x) => x === null || x === undefined ? 'NULL' : typeof x === 'number' ? String(x) : `'${String(x).replace(/'/g, "''")}'`;
const ins = (tabel, kolom, nilai) => baris.push(`INSERT INTO ${tabel} (${kolom.join(',')}) VALUES (${nilai.map(v).join(',')});`);

function acak(benih) { let s = benih >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
const r = acak(1509);
const pilih = (a) => a[Math.floor(r() * a.length)];
const hariLalu = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString().slice(0, 10); };
const hariIni = new Date().toISOString().slice(0, 10);

const WILAYAH = [
  ['3171', 'Kota Jakarta Pusat', 'Unit Cempaka Putih', -6.182, 106.843],
  ['3172', 'Kota Jakarta Utara', 'Unit Koja', -6.121, 106.900],
  ['3173', 'Kota Jakarta Barat', 'Unit Kalideres', -6.155, 106.713],
  ['3174', 'Kota Jakarta Selatan', 'Unit Pasar Minggu', -6.284, 106.844],
  ['3175', 'Kota Jakarta Timur', 'Unit Cakung', -6.226, 106.927],
  ['3276', 'Kota Depok', 'Unit Sawangan', -6.400, 106.818],
  ['3275', 'Kota Bekasi', 'Unit Pondok Gede', -6.283, 106.952],
  ['3671', 'Kota Tangerang', 'Unit Ciledug', -6.202, 106.631],
  ['3201', 'Kabupaten Bogor', 'Unit Cibinong', -6.482, 106.854],
];
const MANTRI = ['Dedi Haryanto', 'Siti Maesaroh', 'Bagus Wicaksono', 'Rina Oktaviani', 'Yusuf Maulana', 'Tri Lestari'];
const HASIL_KUNJUNGAN = ['bertemu_pemilik', 'bertemu_pegawai', 'tutup', 'alamat_tidak_ditemukan'];

const KOLOM_PELAKU = ['id_pelaku', 'lapisan', 'nama_badan_usaha', 'nib_atau_npwp', 'alamat', 'lat', 'lng',
  'kode_wilayah', 'kabupaten_kota', 'induk_pelaku', 'unit_bri_terdekat', 'status_nasabah_bri',
  'dasar_pemrosesan', 'tanggal_pembaruan_data'];

const baruPelaku = (id, lapisan, nama, w, induk, status, umurData, dasar) =>
  ins('pelaku', KOLOM_PELAKU, [id, lapisan, nama,
    lapisan === 'L3' ? null : `NIB ${8100000000 + Math.floor(r() * 8999999)}`,
    `Jl. ${pilih(['Melati', 'Kenanga', 'Raya Bakti', 'Cempaka', 'Pahlawan', 'Industri'])} No. ${1 + Math.floor(r() * 90)}, ${w[1]}`,
    +(w[3] + (r() - .5) * .06).toFixed(5), +(w[4] + (r() - .5) * .06).toFixed(5),
    w[0], w[1], induk, w[2], status, dasar, hariLalu(umurData)]);

baris.push('-- DATA CONTOH Dashboard Pengawalan Pipeline. Dibuat ' + hariIni + ' oleh tools/buat-seed.mjs.');
baris.push('-- Tidak memuat data nasabah. Semua nama badan usaha, orang, dan angka adalah karangan.');

const W = WILAYAH;
baruPelaku('P0', 'L0', 'PT Pupuk Nusantara Jaya (contoh)', W[0], null, 'simpanan', 4, 'kontrak_kerja_sama');

const namaL1 = ['PT Tani Makmur Distribusi', 'PT Sarana Agro Perkasa', 'PT Mitra Subur Abadi', 'PT Nusa Pupuk Sejahtera'];
const L1 = [];
namaL1.forEach((n, i) => {
  const id = `D1-${i + 1}`, w = W[i % 5];
  baruPelaku(id, 'L1', n, w, 'P0', i < 3 ? 'simpanan' : 'belum', 6 + i * 4, 'kontrak_kerja_sama');
  L1.push({ id, w, nama: n });
});

const L2 = []; let n2 = 0;
for (const p of L1) {
  const jml = 2 + Math.floor(r() * 3);
  for (let i = 0; i < jml; i++) {
    const w = W[Math.floor(r() * W.length)], id = `D2-${++n2}`;
    const nama = `${p.nama.replace(/^PT /, 'Cabang ')} ${w[1].replace('Kota ', '').replace('Kabupaten ', '')} ${i + 1}`;
    baruPelaku(id, 'L2', nama, w, p.id, r() < .6 ? 'simpanan' : 'belum', 10 + Math.floor(r() * 60), 'kontrak_kerja_sama');
    L2.push({ id, w, nama, induk: p.id });
  }
}

const kios = ['Kios Tani', 'Toko Sumber Tani', 'UD Subur Jaya', 'Kios Harapan Tani', 'Toko Pupuk Berkah',
  'UD Mitra Tani', 'Kios Sinar Tani', 'Toko Agro Lestari', 'Kios Rejeki Tani', 'UD Panen Raya'];
const L3 = []; let n3 = 0;
for (const p of L2) {
  const jml = 2 + Math.floor(r() * 5);
  for (let i = 0; i < jml; i++) {
    const w = r() < .75 ? p.w : W[Math.floor(r() * W.length)];
    const id = `K3-${++n3}`;
    baruPelaku(id, 'L3', `${pilih(kios)} ${n3}`, w, p.id,
      r() < .35 ? 'simpanan' : r() < .12 ? 'pinjaman' : 'belum', 2 + Math.floor(r() * 110),
      r() < .9 ? 'persetujuan_pemilik_usaha' : 'kepentingan_sah_bank');
    L3.push({ id, w });
  }
}

// daftar resmi principal (seed; daftar asli belum tersedia)
for (const p of L1) ins('daftar_resmi_principal', ['nama_badan_usaha', 'lapisan', 'induk', 'berlaku_sejak'],
  [p.nama, 'L1', 'PT Pupuk Nusantara Jaya (contoh)', hariLalu(400)]);
for (const p of L2) ins('daftar_resmi_principal', ['nama_badan_usaha', 'lapisan', 'induk', 'berlaku_sejak'],
  [p.nama, 'L2', p.induk, hariLalu(340)]);

// rujukan, kunjungan, riwayat tahap
const KOLOM_RUJUKAN = ['id_rujukan', 'id_pelaku', 'unit_penerima', 'nama_mantri_penanggung_jawab', 'tanggal_dirujuk',
  'tanggal_diterima_unit', 'tanggal_dikunjungi', 'tanggal_rekening_dibuka', 'tanggal_jadi_debitur', 'plafon_disetujui', 'alasan_keluar'];
const KOLOM_TAHAP = ['id_rujukan', 'dari', 'ke', 'waktu', 'oleh', 'catatan'];
const KOLOM_KUNJUNGAN = ['id_rujukan', 'tanggal', 'oleh', 'hasil_kunjungan', 'catatan', 'catatan_lapangan_risiko'];

const kandidat = [...L3, ...L2.slice(0, 6)];
let nr = 0;
for (const p of kandidat) {
  if (r() < .18) continue;
  const id = `R-${String(++nr).padStart(3, '0')}`;
  const umur = 1 + Math.floor(r() * 75);
  const mantri = pilih(MANTRI);
  const tgl = hariLalu(umur);
  const maju = r();
  let diterima = null, dikunjungi = null, rekening = null, debitur = null, plafon = null, keluar = null;
  if (umur > 2 && maju > .18) diterima = hariLalu(umur - 1 - Math.floor(r() * 2));
  if (diterima && umur > 6 && maju > .42) dikunjungi = hariLalu(Math.max(0, umur - 4 - Math.floor(r() * 6)));
  if (dikunjungi && maju > .66) rekening = hariLalu(Math.max(0, umur - 10 - Math.floor(r() * 8)));
  if (rekening && maju > .86) { debitur = hariLalu(Math.max(0, umur - 18 - Math.floor(r() * 10))); plafon = (10 + Math.floor(r() * 40)) * 1e6; }
  if (!dikunjungi && maju < .1) keluar = r() < .5 ? 'menolak' : 'tidak_layak';
  ins('rujukan', KOLOM_RUJUKAN, [id, p.id, p.w[2], mantri, tgl, diterima, dikunjungi, rekening, debitur, plafon, keluar]);

  ins('riwayat_tahap', KOLOM_TAHAP, [id, null, 'dirujuk', tgl + 'T08:00:00', 'seed', 'rujukan masuk dari daftar principal']);
  if (diterima) ins('riwayat_tahap', KOLOM_TAHAP, [id, 'dirujuk', 'diterima_unit', diterima + 'T09:00:00', p.w[2], null]);
  if (dikunjungi) {
    ins('riwayat_tahap', KOLOM_TAHAP, [id, 'diterima_unit', 'dikunjungi', dikunjungi + 'T13:00:00', mantri, null]);
    ins('kunjungan', KOLOM_KUNJUNGAN, [id, dikunjungi, mantri, r() < .8 ? 'bertemu_pemilik' : pilih(HASIL_KUNJUNGAN),
      'Kunjungan pertama, data usaha dicocokkan.', r() < .18 ? 'stok menipis, penjualan turun sejak musim lalu' : null]);
    if (r() < .25) ins('kunjungan', KOLOM_KUNJUNGAN, [id, hariLalu(Math.max(0, umur - 20)), mantri, 'bertemu_pemilik', 'Kunjungan lanjutan.', null]);
  }
  if (rekening) ins('riwayat_tahap', KOLOM_TAHAP, [id, 'dikunjungi', 'rekening_dibuka', rekening + 'T10:00:00', p.w[2], null]);
  if (debitur) ins('riwayat_tahap', KOLOM_TAHAP, [id, 'rekening_dibuka', 'debitur', debitur + 'T10:30:00', p.w[2], `plafon ${plafon}`]);
  if (keluar) ins('riwayat_tahap', KOLOM_TAHAP, [id, 'dirujuk', 'keluar', hariLalu(Math.max(0, umur - 5)) + 'T11:00:00', p.w[2], keluar]);
}

// validasi
const KOLOM_VALIDASI = ['id_validasi', 'id_pelaku', 'klaim_pelaku', 'skor_kemiripan_nama', 'hasil_cocok',
  'bukti_pendukung', 'status_izin_publik', 'tanggal_validasi', 'diputuskan_oleh'];
let nv = 0;
for (const p of [...L2, ...L3.slice(0, 30)]) {
  if (r() < .25) continue;
  const skor = Math.floor(40 + r() * 60);
  const hasil = skor >= 90 ? 'cocok' : skor >= 70 ? 'perlu_ditinjau' : 'tidak_cocok';
  const diputus = hasil === 'perlu_ditinjau' && r() < .5 ? null : 'sistem (seed)';
  ins('validasi', KOLOM_VALIDASI, [`V-${String(++nv).padStart(3, '0')}`, p.id,
    `Mengaku ${p.id.startsWith('D2') ? 'cabang resmi distributor' : 'kios resmi di bawah cabang'} PT Pupuk Nusantara Jaya`,
    skor, hasil, r() < .5 ? 'foto papan nama' : null, r() < .3 ? 'izin_terdaftar' : null,
    hariLalu(Math.floor(r() * 60)) + 'T09:00:00', diputus]);
}

// sinyal risiko — hanya sumber publik yang boleh terisi sekarang
const KOLOM_SINYAL = ['id_pelaku', 'jenis', 'nilai', 'aktif_sejak', 'sumber', 'keterangan'];
for (const p of L3) if (r() < .14) ins('sinyal_risiko', KOLOM_SINYAL, [p.id, 'catatan_lapangan', null, hariLalu(Math.floor(r() * 40)), 'publik', 'catatan mantri: penjualan turun']);
for (const p of L2) if (r() < .18) ins('sinyal_risiko', KOLOM_SINYAL, [p.id, 'stok_lambat', null, hariLalu(Math.floor(r() * 50)), 'publik', 'perputaran stok melambat']);
ins('sinyal_risiko', KOLOM_SINYAL, [null, 'tekanan_sektor', 38, hariLalu(12), 'publik', 'Indeks Keyakinan Konsumen turun dibanding bulan sebelumnya']);
ins('sinyal_risiko', KOLOM_SINYAL, [null, 'tekanan_sektor', 24, hariLalu(20), 'publik', 'Penjualan eceran melambat pada kelompok terkait pertanian']);

// indikator publik — SETIAP ANGKA DI LAYAR HARUS PUNYA BARIS DI SINI
const KOLOM_IND = ['kode', 'nama', 'nilai', 'satuan', 'periode', 'arah', 'sumber_judul', 'sumber_url', 'tanggal_akses', 'keadaan'];
const BI_SK = 'https://www.bi.go.id/id/publikasi/laporan/Default.aspx?id=survei-konsumen';
const BI_SPE = 'https://www.bi.go.id/id/publikasi/laporan/Default.aspx?id=survei-penjualan-eceran';
const BPS = 'https://www.bps.go.id/id/pressrelease';
ins('indikator_publik', KOLOM_IND, ['ikk', 'Indeks Keyakinan Konsumen', 117.2, 'indeks', 'Sep 2026', 'turun', 'Survei Konsumen Bank Indonesia', BI_SK, hariIni, 'contoh']);
ins('indikator_publik', KOLOM_IND, ['penjualan_eceran', 'Indeks Penjualan Riil', 2.1, '% yoy', 'Sep 2026', 'turun', 'Survei Penjualan Eceran Bank Indonesia', BI_SPE, hariIni, 'contoh']);
ins('indikator_publik', KOLOM_IND, ['pdb_pertanian', 'PDB sektor pertanian', 1.4, '% yoy', 'Tw III 2026', 'turun', 'Berita Resmi Statistik BPS', BPS, hariIni, 'contoh']);
ins('indikator_publik', KOLOM_IND, ['nilai_tukar_petani', 'Nilai Tukar Petani', 108.6, 'indeks', 'Sep 2026', 'naik', 'Berita Resmi Statistik BPS', BPS, hariIni, 'contoh']);

// pengguna contoh — satu per peran. PIN WAJIB DIGANTI sebelum tautan disebar (lihat README).
const KOLOM_USER = ['id_pengguna', 'nama', 'jabatan', 'peran', 'pin', 'lingkup_wilayah', 'lingkup_unit', 'lingkup_principal'];
const wilayahRo = W.slice(0, 5).map(w => w[1]).join('|');
ins('pengguna', KOLOM_USER, ['u-principal', 'Hendra Kusuma', 'Perwakilan principal', 'PRINCIPAL', '417203', null, null, 'P0']);
ins('pengguna', KOLOM_USER, ['u-rmcb', 'Riza Pahlevi', 'RM Corporate Banking', 'RM_CB', '528614', null, null, null]);
ins('pengguna', KOLOM_USER, ['u-ro', 'Dio Prakoso', 'RO Jakarta', 'RO', '630925', wilayahRo, null, null]);
ins('pengguna', KOLOM_USER, ['u-kaunit', 'Ratna Dewi', 'Kepala Unit Cempaka Putih', 'KEPALA_UNIT', '741836', null, 'Unit Cempaka Putih', null]);
ins('pengguna', KOLOM_USER, ['u-mantri', 'Dedi Haryanto', 'Mantri', 'MANTRI', '852947', null, 'Unit Cempaka Putih', null]);
ins('pengguna', KOLOM_USER, ['u-risk', 'Lukman Hakim', 'Pengelola risiko', 'RISK', '963158', null, null, null]);
ins('pengguna', KOLOM_USER, ['u-admin', 'Admin Dashboard', 'Pengelola dashboard', 'ADMIN', '174269', null, null, null]);

// ambang & bobot — USULAN TIM, BELUM DIKALIBRASI. Disimpan di basis data, bukan di kode.
const KOLOM_ATUR = ['kunci', 'nilai', 'label', 'kelompok', 'satuan'];
const PENGATURAN = [
  ['ambang_cocok', '90', 'Skor kemiripan minimal untuk "cocok"', 'validasi', 'skor 0–100'],
  ['ambang_tinjau', '70', 'Skor kemiripan minimal untuk "perlu ditinjau"', 'validasi', 'skor 0–100'],
  ['tenggat_kunjungan', '10', 'Tenggat kunjungan setelah rujukan', 'pipeline', 'hari'],
  ['batas_mangkrak', '30', 'Umur rujukan yang disebut mangkrak', 'pipeline', 'hari'],
  ['konversi_kunjungan_hijau', '70', 'Konversi rujukan→kunjungan hijau', 'pipeline', '%'],
  ['konversi_kunjungan_kuning', '40', 'Konversi rujukan→kunjungan kuning', 'pipeline', '%'],
  ['konversi_rekening_hijau', '50', 'Konversi kunjungan→rekening hijau', 'pipeline', '%'],
  ['konversi_rekening_kuning', '25', 'Konversi kunjungan→rekening kuning', 'pipeline', '%'],
  ['konversi_debitur_hijau', '30', 'Konversi rekening→debitur hijau', 'pipeline', '%'],
  ['konversi_debitur_kuning', '15', 'Konversi rekening→debitur kuning', 'pipeline', '%'],
  ['cakupan_hijau', '80', 'Cakupan pemetaan hijau', 'peta', '%'],
  ['cakupan_kuning', '50', 'Cakupan pemetaan kuning', 'peta', '%'],
  ['kesegaran_hijau', '30', 'Kesegaran data hijau', 'peta', 'hari'],
  ['kesegaran_kuning', '90', 'Kesegaran data kuning', 'peta', 'hari'],
  ['porsi_bri_hijau', '70', 'Porsi kanal BRI hijau', 'kebocoran', '%'],
  ['porsi_bri_kuning', '40', 'Porsi kanal BRI kuning', 'kebocoran', '%'],
  ['sinyal_hijau', '5', 'Sinyal per lapisan hijau di bawah', 'risiko', '%'],
  ['sinyal_kuning', '15', 'Sinyal per lapisan kuning di bawah', 'risiko', '%'],
  ['konsentrasi_hijau', '25', 'Konsentrasi eksposur L1 hijau di bawah', 'risiko', '%'],
  ['konsentrasi_kuning', '40', 'Konsentrasi eksposur L1 kuning di bawah', 'risiko', '%'],
  ['berantai_hijau', '30', 'Indeks berantai hijau di bawah', 'risiko', '0–100'],
  ['berantai_kuning', '60', 'Indeks berantai kuning di bawah', 'risiko', '0–100'],
  ['bobot_tunggakan_l3', '0.4', 'Bobot tunggakan L3 pada indeks berantai', 'risiko', 'bobot'],
  ['bobot_tunggakan_l2', '0.3', 'Bobot tunggakan L2 pada indeks berantai', 'risiko', 'bobot'],
  ['bobot_transaksi_l1', '0.2', 'Bobot penurunan transaksi L1', 'risiko', 'bobot'],
  ['bobot_tekanan_sektor', '0.1', 'Bobot tekanan sektor', 'risiko', 'bobot'],
  ['pelaku_didaftarkan_principal', '96', 'Jumlah pelaku yang didaftarkan principal', 'peta', 'pelaku'],
];
for (const p of PENGATURAN) baris.push(
  `INSERT OR IGNORE INTO pengaturan (kunci,nilai,label,kelompok,satuan) VALUES (${p.map(v).join(',')});`);

writeFileSync(join(AKAR, 'seed.sql'), baris.join('\n') + '\n', 'utf8');
console.log(`seed.sql dibuat: ${baris.length} pernyataan · ${1 + L1.length + L2.length + L3.length} pelaku · ${nr} rujukan · ${nv} validasi`);
