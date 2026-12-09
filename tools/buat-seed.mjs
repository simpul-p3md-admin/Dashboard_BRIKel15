/* Membuat seed.sql berisi DATA CONTOH. Jalankan ulang bila tanggalnya sudah terlalu mundur:
     node tools/buat-seed.mjs

   Lima rantai distribusi se-Indonesia (keputusan Rafi, 16 Nov 2026). Nama anchornya perusahaan
   sungguhan, tetapi SELURUH jaringan di bawahnya karangan: nama distributor, kios, volume, lama
   usaha, dan status kunjungan. Karena itu nama anchor ditulis "(ilustrasi)", dan tidak satu pun
   dinyatakan sebagai nasabah BRI.

   status_data menjelaskan DARI MANA daftar usaha yang sungguhan akan diambil, bukan apakah
   datanya ada di prototype (di prototype, kelima rantai terisi angka contoh):
     terbuka   daftar usahanya terbuka untuk umum            -> Pupuk Kujang
     sebagian  sebagian dari sumber umum, sisanya dari anchor -> Bio Farma (apotek wajib berizin)
     menunggu  seluruh daftarnya harus diminta ke anchor       -> Semen Gresik, Wings, Astra Agro */
import { writeFileSync, readFileSync } from 'node:fs';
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

/* Wilayah kerja se-Indonesia. Kode empat digit mengikuti kode wilayah Kemendagri/BPS,
   supaya di Pulau Jawa bisa disambungkan ke batas desa.
   Lima kabupaten Jawa Barat pertama SENGAJA diletakkan paling atas: kelimanya menjadi
   lingkup pengguna RO contoh, dan uji hak akses bergantung pada urutan ini.
   kode, kabupaten/kota, BRI Unit, lat, lng, kantor cabang, provinsi */
const WILAYAH = [
  ['3215', 'Kabupaten Karawang', 'Unit Cilamaya', -6.258, 107.496, 'KC Karawang', 'Jawa Barat'],
  ['3215', 'Kabupaten Karawang', 'Unit Tempuran', -6.265, 107.432, 'KC Karawang', 'Jawa Barat'],
  ['3215', 'Kabupaten Karawang', 'Unit Jatisari', -6.364, 107.455, 'KC Karawang', 'Jawa Barat'],
  ['3213', 'Kabupaten Subang', 'Unit Pagaden', -6.459, 107.709, 'KC Subang', 'Jawa Barat'],
  ['3213', 'Kabupaten Subang', 'Unit Pamanukan', -6.282, 107.812, 'KC Subang', 'Jawa Barat'],
  ['3214', 'Kabupaten Purwakarta', 'Unit Plered', -6.608, 107.432, 'KC Purwakarta', 'Jawa Barat'],
  ['3212', 'Kabupaten Indramayu', 'Unit Jatibarang', -6.474, 108.300, 'KC Indramayu', 'Jawa Barat'],
  ['3212', 'Kabupaten Indramayu', 'Unit Haurgeulis', -6.465, 107.939, 'KC Indramayu', 'Jawa Barat'],
  ['3216', 'Kabupaten Bekasi', 'Unit Cikarang', -6.305, 107.172, 'KC Cikarang', 'Jawa Barat'],
  ['3209', 'Kabupaten Cirebon', 'Unit Palimanan', -6.705, 108.431, 'KC Cirebon', 'Jawa Barat'],
  ['3211', 'Kabupaten Sumedang', 'Unit Tanjungsari', -6.903, 107.800, 'KC Sumedang', 'Jawa Barat'],
  ['3273', 'Kota Bandung', 'Unit Cicaheum', -6.903, 107.660, 'KC Bandung', 'Jawa Barat'],
  ['3601', 'Kabupaten Pandeglang', 'Unit Labuan', -6.378, 105.830, 'KC Pandeglang', 'Banten'],
  ['3603', 'Kabupaten Tangerang', 'Unit Balaraja', -6.213, 106.418, 'KC Tangerang', 'Banten'],
  ['3604', 'Kabupaten Serang', 'Unit Ciruas', -6.130, 106.250, 'KC Serang', 'Banten'],
  ['3173', 'Kota Jakarta Pusat', 'Unit Senen', -6.176, 106.843, 'KC Jakarta Senen', 'DKI Jakarta'],
  ['3172', 'Kota Jakarta Timur', 'Unit Cakung', -6.192, 106.945, 'KC Jakarta Cakung', 'DKI Jakarta'],
  ['3324', 'Kabupaten Kendal', 'Unit Weleri', -6.955, 110.072, 'KC Kendal', 'Jawa Tengah'],
  ['3313', 'Kabupaten Karanganyar', 'Unit Karangpandan', -7.605, 111.050, 'KC Karanganyar', 'Jawa Tengah'],
  ['3327', 'Kabupaten Pemalang', 'Unit Comal', -6.891, 109.527, 'KC Pemalang', 'Jawa Tengah'],
  ['3374', 'Kota Semarang', 'Unit Pedurungan', -6.990, 110.460, 'KC Semarang', 'Jawa Tengah'],
  ['3317', 'Kabupaten Rembang', 'Unit Lasem', -6.720, 111.420, 'KC Rembang', 'Jawa Tengah'],
  ['3310', 'Kabupaten Klaten', 'Unit Delanggu', -7.620, 110.700, 'KC Klaten', 'Jawa Tengah'],
  ['3404', 'Kabupaten Sleman', 'Unit Godean', -7.765, 110.295, 'KC Sleman', 'DI Yogyakarta'],
  ['3525', 'Kabupaten Gresik', 'Unit Driyorejo', -7.357, 112.630, 'KC Gresik', 'Jawa Timur'],
  ['3523', 'Kabupaten Tuban', 'Unit Kerek', -6.930, 111.950, 'KC Tuban', 'Jawa Timur'],
  ['3515', 'Kabupaten Sidoarjo', 'Unit Krian', -7.413, 112.580, 'KC Sidoarjo', 'Jawa Timur'],
  ['3522', 'Kabupaten Bojonegoro', 'Unit Kapas', -7.180, 111.900, 'KC Bojonegoro', 'Jawa Timur'],
  ['3509', 'Kabupaten Jember', 'Unit Tanggul', -8.166, 113.470, 'KC Jember', 'Jawa Timur'],
  ['3578', 'Kota Surabaya', 'Unit Rungkut', -7.325, 112.770, 'KC Surabaya', 'Jawa Timur'],
  ['3524', 'Kabupaten Lamongan', 'Unit Babat', -7.120, 112.170, 'KC Lamongan', 'Jawa Timur'],
  ['3507', 'Kabupaten Malang', 'Unit Kepanjen', -8.130, 112.570, 'KC Malang', 'Jawa Timur'],
  ['3506', 'Kabupaten Kediri', 'Unit Pare', -7.760, 112.200, 'KC Kediri', 'Jawa Timur'],
  ['3510', 'Kabupaten Banyuwangi', 'Unit Genteng', -8.370, 114.150, 'KC Banyuwangi', 'Jawa Timur'],
  ['5103', 'Kabupaten Badung', 'Unit Mengwi', -8.545, 115.176, 'KC Denpasar', 'Bali'],
  ['5104', 'Kabupaten Gianyar', 'Unit Ubud', -8.510, 115.265, 'KC Gianyar', 'Bali'],
  ['5171', 'Kota Denpasar', 'Unit Renon', -8.670, 115.230, 'KC Denpasar', 'Bali'],
  ['5271', 'Kota Mataram', 'Unit Cakranegara', -8.590, 116.130, 'KC Mataram', 'Nusa Tenggara Barat'],
  ['5371', 'Kota Kupang', 'Unit Oebobo', -10.170, 123.610, 'KC Kupang', 'Nusa Tenggara Timur'],
  ['1171', 'Kota Banda Aceh', 'Unit Lambaro', 5.548, 95.330, 'KC Banda Aceh', 'Aceh'],
  ['1115', 'Kabupaten Nagan Raya', 'Unit Jeuram', 4.130, 96.480, 'KC Meulaboh', 'Aceh'],
  ['1275', 'Kota Medan', 'Unit Medan Belawan', 3.590, 98.680, 'KC Medan', 'Sumatera Utara'],
  ['1210', 'Kabupaten Labuhanbatu', 'Unit Rantauprapat', 2.103, 99.829, 'KC Rantauprapat', 'Sumatera Utara'],
  ['1208', 'Kabupaten Asahan', 'Unit Kisaran', 2.983, 99.616, 'KC Kisaran', 'Sumatera Utara'],
  ['1371', 'Kota Padang', 'Unit Lubuk Begalung', -0.947, 100.417, 'KC Padang', 'Sumatera Barat'],
  ['1404', 'Kabupaten Pelalawan', 'Unit Pangkalan Kerinci', 0.382, 101.918, 'KC Pangkalan Kerinci', 'Riau'],
  ['1407', 'Kabupaten Rokan Hulu', 'Unit Pasirpengaraian', 0.864, 100.300, 'KC Rokan Hulu', 'Riau'],
  ['1471', 'Kota Pekanbaru', 'Unit Panam', 0.507, 101.447, 'KC Pekanbaru', 'Riau'],
  ['1606', 'Kabupaten Musi Banyuasin', 'Unit Sekayu', -2.864, 103.857, 'KC Sekayu', 'Sumatera Selatan'],
  ['1671', 'Kota Palembang', 'Unit Plaju', -2.990, 104.760, 'KC Palembang', 'Sumatera Selatan'],
  ['1805', 'Kabupaten Lampung Tengah', 'Unit Gunung Sugih', -4.943, 105.223, 'KC Lampung Tengah', 'Lampung'],
  ['1871', 'Kota Bandar Lampung', 'Unit Teluk Betung', -5.428, 105.261, 'KC Bandar Lampung', 'Lampung'],
  ['1571', 'Kota Jambi', 'Unit Jelutung', -1.610, 103.610, 'KC Jambi', 'Jambi'],
  ['1771', 'Kota Bengkulu', 'Unit Panorama', -3.800, 102.280, 'KC Bengkulu', 'Bengkulu'],
  ['1971', 'Kota Pangkalpinang', 'Unit Pangkalbalam', -2.130, 106.115, 'KC Pangkalpinang', 'Kepulauan Bangka Belitung'],
  ['2171', 'Kota Batam', 'Unit Batam Center', 1.128, 104.053, 'KC Batam', 'Kepulauan Riau'],
  ['6106', 'Kabupaten Ketapang', 'Unit Ketapang', -1.853, 109.976, 'KC Ketapang', 'Kalimantan Barat'],
  ['6110', 'Kabupaten Melawi', 'Unit Nanga Pinoh', -0.340, 111.740, 'KC Sintang', 'Kalimantan Barat'],
  ['6201', 'Kabupaten Kotawaringin Barat', 'Unit Pangkalan Bun', -2.680, 111.630, 'KC Pangkalan Bun', 'Kalimantan Tengah'],
  ['6171', 'Kota Pontianak', 'Unit Sungai Raya', -0.040, 109.340, 'KC Pontianak', 'Kalimantan Barat'],
  ['6202', 'Kabupaten Kotawaringin Timur', 'Unit Sampit', -2.533, 112.950, 'KC Sampit', 'Kalimantan Tengah'],
  ['6207', 'Kabupaten Seruyan', 'Unit Kuala Pembuang', -3.390, 112.560, 'KC Seruyan', 'Kalimantan Tengah'],
  ['6310', 'Kabupaten Tanah Bumbu', 'Unit Batulicin', -3.439, 115.976, 'KC Batulicin', 'Kalimantan Selatan'],
  ['6371', 'Kota Banjarmasin', 'Unit Banjarmasin Timur', -3.320, 114.600, 'KC Banjarmasin', 'Kalimantan Selatan'],
  ['6403', 'Kabupaten Kutai Kartanegara', 'Unit Tenggarong', -0.420, 116.990, 'KC Tenggarong', 'Kalimantan Timur'],
  ['6472', 'Kota Samarinda', 'Unit Samarinda Seberang', -0.502, 117.153, 'KC Samarinda', 'Kalimantan Timur'],
  ['6571', 'Kota Tarakan', 'Unit Tarakan', 3.300, 117.630, 'KC Tarakan', 'Kalimantan Utara'],
  ['7203', 'Kabupaten Morowali', 'Unit Bungku', -2.480, 121.880, 'KC Morowali', 'Sulawesi Tengah'],
  ['7205', 'Kabupaten Donggala', 'Unit Banawa', -0.680, 119.740, 'KC Palu', 'Sulawesi Tengah'],
  ['7605', 'Kabupaten Pasangkayu', 'Unit Pasangkayu', -1.170, 119.380, 'KC Mamuju', 'Sulawesi Barat'],
  ['7604', 'Kabupaten Mamuju', 'Unit Mamuju', -2.680, 118.890, 'KC Mamuju', 'Sulawesi Barat'],
  ['7471', 'Kota Kendari', 'Unit Mandonga', -3.990, 122.510, 'KC Kendari', 'Sulawesi Tenggara'],
  ['7571', 'Kota Gorontalo', 'Unit Kota Selatan', 0.540, 123.060, 'KC Gorontalo', 'Gorontalo'],
  ['7308', 'Kabupaten Bone', 'Unit Watampone', -4.538, 120.330, 'KC Bone', 'Sulawesi Selatan'],
  ['7317', 'Kabupaten Luwu', 'Unit Belopa', -3.380, 120.350, 'KC Luwu', 'Sulawesi Selatan'],
  ['7371', 'Kota Makassar', 'Unit Panakkukang', -5.150, 119.440, 'KC Makassar', 'Sulawesi Selatan'],
  ['7171', 'Kota Manado', 'Unit Tuminting', 1.480, 124.850, 'KC Manado', 'Sulawesi Utara'],
  ['8171', 'Kota Ambon', 'Unit Ambon', -3.695, 128.190, 'KC Ambon', 'Maluku'],
  ['8271', 'Kota Ternate', 'Unit Ternate', 0.790, 127.380, 'KC Ternate', 'Maluku Utara'],
  ['9171', 'Kota Sorong', 'Unit Sorong', -0.900, 131.300, 'KC Sorong', 'Papua Barat'],
  ['9471', 'Kota Jayapura', 'Unit Abepura', -2.600, 140.680, 'KC Jayapura', 'Papua'],
];
const W = WILAYAH;
const wilayahDi = (provinsi) => W.filter(w => provinsi.includes(w[6]));

/* Petugas lapangan pada data contoh. Nama dibuat fiktif. "Pengguna Mantri (contoh)" hanya
   ditugaskan di Unit Cilamaya, supaya lingkup peran Mantri tidak melompat ke Papua. */
const MANTRI_UTAMA = 'Pengguna Mantri (contoh)';
const PETUGAS_LAIN = ['Petugas Lapangan 2 (contoh)', 'Petugas Lapangan 3 (contoh)',
  'Petugas Lapangan 4 (contoh)', 'Petugas Lapangan 5 (contoh)'];
const KANTOR_RO = 'Kantor Wilayah';

const KOLOM_PELAKU = ['id_pelaku', 'id_rantai', 'lapisan', 'nama_badan_usaha', 'nib_atau_npwp', 'alamat', 'lat', 'lng',
  'kode_wilayah', 'kabupaten_kota', 'provinsi', 'induk_pelaku', 'unit_bri_terdekat', 'status_nasabah_bri',
  'dasar_pemrosesan', 'tanggal_pembaruan_data', 'tahun_berdiri', 'frekuensi_pembelian',
  'volume_pembelian_ton', 'nilai_pembelian_rp', 'kantor_penanganan', 'sudah_dikunjungi', 'kecamatan',
  'potensi_casa_rp', 'potensi_pinjaman_rp', 'potensi_oleh', 'potensi_waktu'];

/* Potensi CASA dan pinjaman (mentoring 4, 9 Des 2026): ANGKA CONTOH, diturunkan dari belanja ke anchor.
   Sekitar seperempat dibiarkan kosong karena di lapangan kolom ini boleh kosong. Memakai deret acak
   sendiri supaya data lain tidak berubah. */
const rPot = acak(9090);
const potensiDari = (nilai, lapisan) => {
  if (!nilai || lapisan === 'L0' || rPot() < .25) return [null, null, null, null];
  const bulat5 = (x) => Math.round(x / 1e5) * 1e5;
  return [bulat5(nilai * (.3 + rPot() * 1.2)), bulat5(nilai * (1 + rPot() * 2)), 'daftar anchor (RM CB)', null];
};

/* Kecamatan tiap titik (Pulau Jawa saja; di luar Jawa batas kecamatannya belum ada), dipakai
   untuk wilayah kerja: satu kecamatan dimiliki satu unit (mentoring 17 Nov 2026). */
const KEC = {};
function kecDi(kodeKab) {
  const prov = kodeKab.slice(0, 2);
  if (!['31', '32', '33', '34', '35', '36'].includes(prov)) return null;
  KEC[prov] ??= JSON.parse(readFileSync(join(AKAR, 'web', 'peta', 'kec', prov + '.json'), 'utf8'))
    .map(([kode, nama, , g]) => ({ kode: String(kode), nama, cincin: g.map(urai).filter(c => c.length > 2) }));
  return KEC[prov].filter(k => k.kode.startsWith(kodeKab));
}
function kecamatanTitik(lat, lng, kodeKab) {
  const ks = kecDi(kodeKab);
  if (!ks || !ks.length) return null;
  const isi = ks.find(k => didalam(lng, lat, k.cincin));
  if (isi) return isi.nama;
  let terdekat = null, jarak = Infinity;
  for (const k of ks) {
    const c = k.cincin[0];
    const x = c.reduce((s, p) => s + p[0], 0) / c.length, y = c.reduce((s, p) => s + p[1], 0) / c.length;
    const d = (x - lng) ** 2 + (y - lat) ** 2;
    if (d < jarak) { jarak = d; terdekat = k.nama; }
  }
  return terdekat;
}

/* Sebaran titik di dalam batas kabupatennya (audit 16 Nov 2026). Dulu titik hanya digeser ±4 km
   dari satu koordinat, sehingga di peta tampak menggumpal di satu tempat per kabupaten. Sekarang
   titik diacak di dalam poligon kabupaten yang sama dengan yang dipakai peta, dengan kepadatan
   yang menurun dari pusat kota kecamatan. Memakai pengacak tersendiri supaya angka contoh
   lainnya tidak ikut berubah. */
function urai(e) { const c = []; let x = 0, y = 0; for (let i = 0; i < e.length; i += 2) { x += e[i]; y += e[i + 1]; c.push([x / 1e4, y / 1e4]); } return c; }
const POLIGON_KAB = JSON.parse(readFileSync(join(AKAR, 'web', 'peta', 'kab.json'), 'utf8'))
  .map(([, , g]) => g.map(urai).filter(c => c.length > 2));
function didalam(x, y, cincin) {
  let isi = false;
  for (const c of cincin) for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [xi, yi] = c[i], [xj, yj] = c[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) isi = !isi;
  }
  return isi;
}
const cachePoligon = {};
const rk = acak(1709);
function sebar(w) {
  const g = cachePoligon[w[0]] ??= POLIGON_KAB.find(c => didalam(w[4], w[3], c)) || null;
  const jari = w[1].startsWith('Kota') ? .045 : .2;
  for (let i = 0; i < 80; i++) {
    const x = w[4] + (rk() + rk() - 1) * jari, y = w[3] + (rk() + rk() - 1) * jari;
    if (!g || didalam(x, y, g)) return [y, x];
  }
  return [w[3], w[4]];
}

function baruPelaku(o) {
  const volume = o.volume === null ? null : Math.round(o.volume * 10) / 10;
  r(); r();   // dua angka acak yang dulu dipakai menggeser titik; tetap diambil supaya data lain tidak berubah
  const [lat, lng] = o.lapisan === 'L0' ? [o.w[3], o.w[4]] : sebar(o.w);
  const kec = kecamatanTitik(lat, lng, o.w[0]);
  ins('pelaku', KOLOM_PELAKU, [
    o.id, o.rantai, o.lapisan, o.nama,
    o.lapisan === 'L3' ? null : `NIB ${8100000000 + bulat(0, 8999999)}`,
    `Jl. ${pilih(['Raya Industri', 'Pahlawan', 'Melati', 'Kenanga', 'Raya Bakti', 'Pasar Baru', 'Merdeka', 'Sudirman'])} No. ${bulat(1, 90)}, ${o.w[1]}`,
    +lat.toFixed(5), +lng.toFixed(5),
    o.w[0], o.w[1], o.w[6], o.induk, o.w[2], o.status, o.dasar, hariLalu(o.umurData),
    o.tahun, o.frekuensi === null ? null : Math.round(o.frekuensi * 10) / 10,
    volume, volume === null || o.harga === null ? null : Math.round(volume * o.harga),
    o.kantor, o.dikunjungi ? 1 : 0, kec,
    ...potensiDari(volume === null || o.harga === null ? null : Math.round(volume * o.harga), o.lapisan),
  ]);
  return { kec, nilai: volume === null || o.harga === null ? null : Math.round(volume * o.harga) };
}

/* Bobot sebaran nasional, kira-kira mengikuti jumlah penduduk per provinsi. Dipakai rantai yang
   pasarnya seluruh Indonesia (barang konsumsi, farmasi): makin padat penduduknya, makin banyak
   pengecernya, tetapi tidak ada provinsi yang kosong. */
const NASIONAL = {
  'Jawa Barat': 17, 'Jawa Timur': 15, 'Jawa Tengah': 13, 'Sumatera Utara': 5.3, 'Banten': 4.5,
  'DKI Jakarta': 4, 'Sulawesi Selatan': 3.3, 'Lampung': 3.2, 'Sumatera Selatan': 3.1, 'Riau': 2.4,
  'Nusa Tenggara Timur': 2, 'Sumatera Barat': 2, 'Kalimantan Barat': 2, 'Nusa Tenggara Barat': 2,
  'Aceh': 2, 'Bali': 1.6, 'Papua': 1.6, 'Kalimantan Selatan': 1.5, 'Kalimantan Timur': 1.4,
  'DI Yogyakarta': 1.4, 'Jambi': 1.3, 'Sulawesi Tengah': 1.1, 'Kalimantan Tengah': 1, 'Sulawesi Tenggara': 1,
  'Sulawesi Utara': 1, 'Kepulauan Riau': .8, 'Bengkulu': .8, 'Maluku': .7, 'Kepulauan Bangka Belitung': .6,
  'Sulawesi Barat': .6, 'Gorontalo': .5, 'Maluku Utara': .5, 'Papua Barat': .5, 'Kalimantan Utara': .3,
};

/* Membagi n ke beberapa kelompok menurut bobot (sisa terbesar), dengan jatah minimal per kelompok. */
function bagi(n, bobot, minimal = 0) {
  const kunci = Object.keys(bobot);
  const hasil = Object.fromEntries(kunci.map(k => [k, minimal]));
  let sisa = n - minimal * kunci.length;
  if (sisa < 0) throw new Error('jatah minimal melebihi jumlah');
  const total = kunci.reduce((s, k) => s + bobot[k], 0);
  const mentah = kunci.map(k => ({ k, v: (bobot[k] / total) * sisa }));
  for (const m of mentah) { const f = Math.floor(m.v); hasil[m.k] += f; sisa -= f; }
  mentah.sort((a, b) => (b.v % 1) - (a.v % 1));
  for (let i = 0; sisa > 0; i = (i + 1) % mentah.length) { hasil[mentah[i].k]++; sisa--; }
  return hasil;
}
const jarak2 = (a, b) => (a[3] - b[3]) ** 2 + (a[4] - b[4]) ** 2;

/* ================= lima rantai =================
   Sebutan pendek lapisan memakai bahasa sehari-hari (arahan coach 16 Nov 2026);
   istilah resminya tetap ditulis di nama lapisan supaya tidak hilang. */
const RANTAI = [
  {
    id: 'R-PUPUK', nama: 'Pupuk Kujang', anchor: 'PT Pupuk Kujang (ilustrasi)', sektor: 'Pupuk bersubsidi',
    lokasiAnchor: ['3215', 'Kabupaten Karawang', 'Unit Cikampek', -6.418, 107.458, 'KC Karawang', 'Jawa Barat'],
    /* Wilayah tanggung jawab penyaluran pupuk bersubsidi Pupuk Kujang: Jawa Barat dan Banten. */
    bobot: { 'Jawa Barat': 85, 'Banten': 15 }, minimal: 0,
    /* Istilah resmi pupuk (K-021, ditegaskan Rafi 18 Nov 2026): PUD dan PPTS hanya untuk rantai ini. */
    l1: ['PUD', 'PUD · distributor resmi pupuk', KANTOR_RO],
    l2: ['PPTS', 'PPTS · kios resmi', 'Kantor cabang'],
    l3: ['Petani', 'Petani dan kelompok tani', 'BRI Unit'],
    status: 'terbuka',
    sumber: 'Pupuk Indonesia, Kementan (e-Alokasi, e-RDKK), SK Alokasi per kabupaten',
    catatan: 'Dikerjakan lebih dulu karena daftar distributor dan kiosnya terbuka untuk umum, '
      + 'jadi bisa didata tanpa data internal bank.',
    tahunAnchor: 1975, harga: 2250000, satuan: 'ton', awalanL1: 'PT ',
    jumlahL1: 20, targetL2: 142, rentangL3: [0, 2],
    namaL1: ['Tani Makmur Sejahtera', 'Sarana Agro Perkasa', 'Mitra Subur Abadi', 'Nusa Tani Lestari',
      'Karya Bumi Agung', 'Panen Jaya Utama', 'Agro Mandiri Perkasa', 'Sumber Tani Nusantara',
      'Bumi Hijau Sentosa', 'Cipta Tani Mandiri', 'Harapan Agro Sejahtera', 'Dharma Tani Perkasa',
      'Sinar Agro Nusantara', 'Griya Tani Makmur', 'Barokah Agro Lestari', 'Wira Tani Sentosa',
      'Jaya Agro Persada', 'Tunas Subur Mandiri', 'Pertiwi Agro Utama', 'Lumbung Tani Jaya'],
    namaL2: ['Kios Tani', 'UD Sumber Tani', 'Toko Subur Jaya', 'Kios Harapan Tani', 'UD Pupuk Berkah',
      'Kios Mitra Tani', 'Toko Sinar Tani', 'UD Agro Lestari', 'Kios Rejeki Tani', 'Toko Panen Raya',
      'UD Tani Sejahtera', 'Kios Sumber Rejeki'],
    namaL3: ['Kelompok Tani Sri Rejeki', 'Poktan Sumber Makmur', 'Kelompok Tani Tunas Harapan',
      'Poktan Karya Bakti', 'Kelompok Tani Mekar Jaya', 'Poktan Sido Rukun', 'Kelompok Tani Bina Usaha',
      'Poktan Harapan Mulya'],
    volL1: [180, 2400], volL2: [4, 95], volL3: [0.4, 6],
    frekL1: [4, 26], frekL2: [1, 12], frekL3: [0.5, 4],
  },
  {
    id: 'R-SEMEN', nama: 'Semen Gresik', anchor: 'PT Semen Gresik (ilustrasi)', sektor: 'Bahan bangunan',
    lokasiAnchor: ['3525', 'Kabupaten Gresik', 'Unit Gresik Kota', -7.155, 112.652, 'KC Gresik', 'Jawa Timur'],
    /* Sekitar 45% diserap Jawa Timur, sisanya Jawa Tengah, Bali, dan sekitarnya (Bisnis.com,
       23 Jan 2014); pabrik di Tuban dan Rembang. Paling jauh Bali dan Jawa Tengah. */
    bobot: { 'Jawa Timur': 52, 'Jawa Tengah': 28, 'Bali': 13, 'DI Yogyakarta': 7 }, minimal: 0,
    l1: ['Distributor', 'Distributor resmi semen', KANTOR_RO],
    l2: ['Toko', 'Toko bangunan', 'Kantor cabang'],
    l3: ['Pemborong', 'Pemborong dan tukang', 'BRI Unit'],
    status: 'menunggu',
    sumber: 'Daftar distributor dan toko bangunan hanya dipegang anchor; tidak ada daftar resmi yang terbuka',
    catatan: 'Ujung rantainya toko bangunan dan pemborong, yang banyak di antaranya usaha mikro. '
      + 'Berbeda dengan kios pupuk, daftarnya harus diminta ke anchor.',
    tahunAnchor: 1957, harga: 1150000, satuan: 'ton', awalanL1: 'PT ',
    jumlahL1: 14, targetL2: 160, rentangL3: [0, 1],
    namaL1: ['Graha Semen Perkasa', 'Mitra Bangun Nusantara', 'Karya Beton Sejahtera', 'Sentosa Bangun Jaya',
      'Adi Semen Mandiri', 'Bumi Konstruksi Utama', 'Tirta Bangun Lestari', 'Pilar Nusa Perkasa',
      'Cipta Beton Abadi', 'Wira Bangun Persada', 'Kokoh Sarana Niaga', 'Puncak Bangun Sentosa',
      'Dewata Bangun Jaya', 'Mataram Semen Lestari'],
    namaL2: ['TB Sumber Bangunan', 'Toko Bangunan Jaya', 'TB Mitra Karya', 'TB Sinar Abadi',
      'Depo Bangunan Makmur', 'TB Kokoh Jaya', 'Toko Besi Sejahtera', 'TB Berkah Material'],
    namaL3: ['Pemborong Mandiri', 'Kelompok Tukang Bina Karya', 'CV Karya Bangun',
      'Pemborong Sumber Rejeki', 'Tukang Mitra Usaha'],
    volL1: [800, 6000], volL2: [20, 300], volL3: [2, 20],
    frekL1: [6, 30], frekL2: [2, 14], frekL3: [0.5, 5],
  },
  {
    id: 'R-KONSUMSI', nama: 'Wings', anchor: 'Wings Group (ilustrasi)', sektor: 'Barang konsumsi',
    lokasiAnchor: ['3578', 'Kota Surabaya', 'Unit Tandes', -7.255, 112.680, 'KC Surabaya', 'Jawa Timur'],
    /* Barang konsumsi: seluruh Indonesia mengikuti penduduk, terpadat di Jawa. */
    bobot: NASIONAL, minimal: 1,
    l1: ['Distributor', 'Distributor wilayah', KANTOR_RO],
    l2: ['Grosir', 'Grosir dan agen', 'Kantor cabang'],
    l3: ['Warung', 'Warung dan toko kelontong', 'BRI Unit'],
    status: 'menunggu',
    sumber: 'Daftar distributor dari anchor; warung hanya sebagian terdata lewat Agen BRILink',
    catatan: 'Rantai yang paling dekat dengan nasabah mikro: ujungnya warung, yang banyak di antaranya '
      + 'sudah menjadi Agen BRILink. Jangkauannya paling luas, di hampir seluruh provinsi.',
    tahunAnchor: 1948, harga: 9500000, satuan: 'ton', awalanL1: 'PT ',
    jumlahL1: 12, targetL2: 200, rentangL3: [0, 2],
    namaL1: ['Niaga Sejahtera Utama', 'Prima Distribusi Nusantara', 'Sumber Niaga Lestari',
      'Anugerah Dagang Perkasa', 'Mitra Niaga Abadi', 'Cakra Distribusi Jaya', 'Tunas Niaga Mandiri',
      'Sentral Niaga Indah', 'Pelita Distribusi Makmur', 'Borneo Niaga Raya', 'Celebes Distribusi Utama',
      'Andalas Niaga Sentosa'],
    namaL2: ['Grosir Berkah', 'Agen Sumber Rejeki', 'Grosir Mitra Usaha', 'Agen Jaya Makmur',
      'Grosir Harapan Baru', 'Agen Sinar Dagang', 'Toko Grosir Murah Jaya', 'Grosir Barokah'],
    namaL3: ['Warung Bu Siti', 'Toko Kelontong Rahmat', 'Warung Pak Dedi', 'Warung Berkah',
      'Toko Kelontong Sumber Rejeki', 'Warung Madura Jaya', 'Toko Sembako Ibu Ani'],
    volL1: [60, 420], volL2: [3, 28], volL3: [0.2, 2],
    frekL1: [8, 30], frekL2: [4, 24], frekL3: [2, 12],
  },
  {
    id: 'R-SAWIT', nama: 'Astra Agro Lestari', anchor: 'PT Astra Agro Lestari Tbk (ilustrasi)', sektor: 'Perkebunan kelapa sawit',
    lokasiAnchor: ['3172', 'Kota Jakarta Timur', 'Unit Pulogadung', -6.190, 106.905, 'KC Jakarta Cakung', 'DKI Jakarta'],
    /* Delapan provinsi kebun di Sumatera, Kalimantan, Sulawesi (Mongabay, 28 Jun 2024). */
    bobot: { 'Kalimantan Tengah': 22, 'Riau': 15, 'Sulawesi Barat': 14, 'Kalimantan Timur': 12,
      'Sulawesi Tengah': 12, 'Kalimantan Selatan': 10, 'Kalimantan Barat': 9, 'Aceh': 6 }, minimal: 0,
    l1: ['Koperasi', 'Koperasi dan agen pengumpul', KANTOR_RO],
    l2: ['Pengepul', 'Pengepul tandan buah segar (TBS)', 'Kantor cabang'],
    l3: ['Petani', 'Petani plasma dan swadaya', 'BRI Unit'],
    status: 'menunggu',
    sumber: 'Data kemitraan plasma dan pemasok TBS hanya dipegang anchor',
    catatan: 'Satu-satunya rantai yang seluruhnya di luar Jawa: Sumatera, Kalimantan, dan Sulawesi. '
      + 'Di peta, rantai ini berhenti di tingkat kabupaten.',
    tahunAnchor: 1988, harga: 2800000, satuan: 'ton TBS', awalanL1: '',
    jumlahL1: 9, targetL2: 100, rentangL3: [1, 2],
    namaL1: ['Koperasi Sawit Lestari', 'KUD Tunas Harapan', 'Koperasi Plasma Maju Bersama', 'KUD Sumber Sawit',
      'Koperasi Tani Makmur Sejahtera', 'KUD Karya Mandiri', 'Koperasi Produsen Sawit Rakyat',
      'KUD Sawit Bersatu', 'Koperasi Plasma Sejahtera'],
    namaL2: ['Pengepul TBS Mandiri', 'Ramp TBS Sumber Jaya', 'Pengepul Buah Sawit Makmur',
      'Ramp Sawit Berkah', 'Pengepul Tandan Harapan'],
    namaL3: ['Petani Plasma Blok', 'Kelompok Tani Sawit Rakyat', 'Petani Swadaya Kebun', 'Kelompok Tani Tunas Sawit'],
    volL1: [300, 3000], volL2: [40, 400], volL3: [2, 18],
    frekL1: [4, 20], frekL2: [4, 16], frekL3: [2, 6],
  },
  {
    id: 'R-FARMASI', nama: 'Bio Farma', anchor: 'PT Bio Farma (ilustrasi)', sektor: 'Farmasi',
    lokasiAnchor: ['3273', 'Kota Bandung', 'Unit Pasteur', -6.897, 107.598, 'KC Bandung', 'Jawa Barat'],
    /* Seluruh 34 provinsi: sistem distribusi Bio Farma menjangkau 34 provinsi dan 626 titik
       kabupaten/kota (biofarma.co.id). Tiap provinsi paling sedikit dua apotek. */
    bobot: NASIONAL, minimal: 2,
    l1: ['PBF', 'Pedagang Besar Farmasi', KANTOR_RO],
    l2: ['Apotek', 'Apotek dan toko obat berizin', 'Kantor cabang'],
    l3: ['Klinik', 'Klinik dan praktik mandiri', 'BRI Unit'],
    status: 'sebagian',
    sumber: 'Izin PBF dan apotek terdaftar di Kemenkes; hubungan dagangnya dengan anchor dari anchor',
    catatan: 'Daftar apoteknya sebagian terbuka karena apotek wajib berizin. Yang tidak terbuka adalah '
      + 'apotek mana yang membeli dari distributor mana.',
    tahunAnchor: 1890, harga: 1850000, satuan: 'koli', awalanL1: 'PT ',
    jumlahL1: 14, targetL2: 190, rentangL3: [0, 1],
    namaL1: ['Sehat Nusantara', 'Medika Farma Utama', 'Sarana Husada Distribusi', 'Prima Medika Niaga',
      'Karya Farma Abadi', 'Nusa Medika Distribusi', 'Andalas Medika', 'Borneo Farma Niaga',
      'Celebes Husada', 'Timur Medika Utama', 'Bali Nusra Farma', 'Pasundan Medika', 'Jatim Husada Niaga',
      'Maluku Papua Medika'],
    namaL2: ['Apotek Mitra Sehat', 'Apotek Kimia Sehat', 'Apotek Sumber Waras', 'Apotek Keluarga',
      'Apotek Bunda', 'Apotek Sehat Sentosa', 'Toko Obat Sejahtera'],
    namaL3: ['Klinik Pratama Harapan', 'Praktik Dokter Bersama', 'Klinik Pratama Sehat Keluarga',
      'Bidan Praktik Mandiri', 'Klinik Pratama Medika'],
    volL1: [400, 4000], volL2: [10, 120], volL3: [2, 25],
    frekL1: [8, 26], frekL2: [4, 18], frekL3: [1, 6],
  },
];

baris.push('-- DATA CONTOH Dashboard Pengawalan Pipeline. Dibuat ' + hariIni + ' oleh tools/buat-seed.mjs.');
baris.push('-- Lima rantai se-Indonesia. Nama anchor sungguhan sebagai ilustrasi; seluruh jaringan di bawahnya karangan.');
baris.push('-- Tidak memuat data nasabah. Satu-satunya angka sungguhan ada di tabel indikator_publik.');

const KOLOM_RANTAI = ['id_rantai', 'nama', 'anchor', 'sektor', 'urutan',
  'kode_l1', 'nama_l1', 'kantor_l1', 'kode_l2', 'nama_l2', 'kantor_l2', 'kode_l3', 'nama_l3', 'kantor_l3',
  'status_data', 'sumber_data', 'satuan_volume', 'pelaku_didaftarkan', 'catatan'];

const semuaPelaku = [];
const hasil = [];
/* Baris rantai disisipkan di depan seluruh INSERT lain, karena pelaku dan daftar resmi
   menunjuk ke tabel rantai lewat foreign key. */
const barisRantai = [];
const posisiRantai = baris.length;

RANTAI.forEach((c, urut) => {
  const daerah = wilayahDi(Object.keys(c.bobot));
  for (const p of Object.keys(c.bobot))
    if (!daerah.some(w => w[6] === p)) throw new Error(`Provinsi ${p} (${c.nama}) tidak punya wilayah di daftar`);
  const wilayahProv = (p) => daerah.filter(w => w[6] === p);
  const L1 = [], L2 = [], L3 = [];

  /* L0 · anchor, di kantor pusatnya sendiri */
  baruPelaku({
    id: `${c.id}-A0`, rantai: c.id, lapisan: 'L0', nama: c.anchor, w: c.lokasiAnchor, induk: null,
    status: 'simpanan', umurData: bulat(2, 10), dasar: 'kontrak_kerja_sama', tahun: c.tahunAnchor,
    frekuensi: null, volume: null, harga: c.harga, kantor: 'Corporate Banking', dikunjungi: true,
  });

  /* L1 · jumlah distributor per provinsi mengikuti bobot pasar anchor, lalu digilir di
     kabupaten/kota provinsi itu. Provinsi kecil bisa tanpa distributor sendiri; pengecernya
     dilayani distributor terdekat di provinsi tetangga. */
  const jatahL1 = bagi(c.jumlahL1, c.bobot, 0);
  const tempatL1 = [];
  for (const [p, n] of Object.entries(jatahL1)) {
    const ws = wilayahProv(p);
    for (let i = 0; i < n; i++) tempatL1.push(ws[(i + urut) % ws.length]);
  }
  for (let i = 0; i < c.jumlahL1; i++) {
    const id = `${c.id}-L1-${String(i + 1).padStart(2, '0')}`;
    const w = tempatL1[i];
    const nama = `${c.awalanL1}${c.namaL1[i % c.namaL1.length]}`;
    const k = r() < .45;
    const t1 = baruPelaku({
      id, rantai: c.id, lapisan: 'L1', nama, w, induk: `${c.id}-A0`,
      status: r() < .7 ? 'simpanan' : 'belum', umurData: bulat(3, 70), dasar: 'kontrak_kerja_sama',
      tahun: bulat(1994, 2019), frekuensi: antara(...c.frekL1), volume: antara(...c.volL1),
      harga: c.harga, kantor: c.l1[2], dikunjungi: k,
    });
    L1.push({ id, w, nama, k, ...t1 });
  }

  /* L2 · jumlah pengecer per provinsi juga mengikuti bobot (dengan jatah minimal untuk rantai
     nasional), lalu tiap pengecer disambungkan ke distributor TERDEKAT. Bila ada beberapa
     distributor di sekitar yang sama, dipilih acak di antaranya supaya tidak menumpuk ke satu. */
  const jatahL2 = bagi(c.targetL2, c.bobot, c.minimal || 0);
  const tempatL2 = [];
  for (const [p, n] of Object.entries(jatahL2)) {
    const ws = wilayahProv(p);
    for (let i = 0; i < n; i++) tempatL2.push(pilih(ws));
  }
  const indukTerdekat = (w) => {
    const d = L1.map(p => jarak2(p.w, w));
    const dekat = Math.min(...d);
    const calon = L1.filter((_, i) => d[i] <= dekat + 0.15);
    return pilih(calon);
  };
  let n2 = 0;
  {
    for (const w of tempatL2) {
      const p = indukTerdekat(w);
      const id = `${c.id}-L2-${String(++n2).padStart(3, '0')}`;
      const k = r() < .3;
      const t2 = baruPelaku({
        id, rantai: c.id, lapisan: 'L2', nama: `${pilih(c.namaL2)} ${n2}`, w, induk: p.id,
        status: r() < .4 ? 'simpanan' : r() < .12 ? 'pinjaman' : 'belum',
        umurData: bulat(5, 110), dasar: 'persetujuan_pemilik_usaha',
        tahun: bulat(2004, 2024), frekuensi: antara(...c.frekL2), volume: antara(...c.volL2),
        harga: c.harga, kantor: w[5], dikunjungi: k,
      });
      L2.push({ id, w, k, ...t2 });
    }
  }

  /* L3 · selalu di daerah induknya */
  let n3 = 0;
  for (const p of L2) {
    for (let i = 0, jml = bulat(...c.rentangL3); i < jml; i++) {
      const id = `${c.id}-L3-${String(++n3).padStart(3, '0')}`;
      const k = r() < .18;
      const t3 = baruPelaku({
        id, rantai: c.id, lapisan: 'L3', nama: `${pilih(c.namaL3)} ${n3}`, w: p.w, induk: p.id,
        status: r() < .3 ? 'simpanan' : r() < .1 ? 'pinjaman' : 'belum',
        umurData: bulat(5, 130), dasar: 'persetujuan_pemilik_usaha',
        tahun: bulat(2008, 2025), frekuensi: antara(...c.frekL3), volume: antara(...c.volL3),
        harga: c.harga, kantor: p.w[2], dikunjungi: k,
      });
      L3.push({ id, w: p.w, k, ...t3 });
    }
  }

  /* Jumlah menurut anchor selalu lebih besar dari yang terpetakan, supaya angka
     "cakupan pemetaan" ada artinya. */
  const terpetakan = 1 + L1.length + L2.length + L3.length;
  const didaftarkan = Math.round(terpetakan * (1.22 + urut * 0.04));

  barisRantai.push(`INSERT INTO rantai (${KOLOM_RANTAI.join(',')}) VALUES (${[
    c.id, c.nama, c.anchor, c.sektor, urut,
    c.l1[0], c.l1[1], c.l1[2], c.l2[0], c.l2[1], c.l2[2], c.l3[0], c.l3[1], c.l3[2],
    c.status, c.sumber, c.satuan, didaftarkan, c.catatan].map(v).join(',')});`);

  for (const p of L1) semuaPelaku.push({ ...p, lapisan: 'L1', rantai: c.id, cfg: c });
  for (const p of L2) semuaPelaku.push({ ...p, lapisan: 'L2', rantai: c.id, cfg: c });
  for (const p of L3) semuaPelaku.push({ ...p, lapisan: 'L3', rantai: c.id, cfg: c });
  hasil.push({ c, L1, L2, L3, terpetakan, didaftarkan, provinsi: new Set(daerah.map(w => w[6])).size });

  for (const p of L1) ins('daftar_resmi_principal', ['id_rantai', 'nama_badan_usaha', 'lapisan', 'induk', 'berlaku_sejak'],
    [c.id, p.nama, 'L1', c.anchor, hariLalu(380)]);
});

/* ---------- rujukan: riwayat perjalanan, bukan lagi layar utama ---------- */
const KOLOM_RUJUKAN = ['id_rujukan', 'id_pelaku', 'unit_penerima', 'nama_mantri_penanggung_jawab', 'tanggal_dirujuk',
  'tanggal_diterima_unit', 'tanggal_dikunjungi', 'tanggal_rekening_dibuka', 'tanggal_jadi_debitur', 'plafon_disetujui', 'alasan_keluar'];
const KOLOM_TAHAP = ['id_rujukan', 'dari', 'ke', 'waktu', 'oleh', 'catatan'];
const KOLOM_KUNJUNGAN = ['id_rujukan', 'tanggal', 'oleh', 'hasil_kunjungan', 'catatan', 'catatan_lapangan_risiko'];

/* ---------- wilayah kerja (mentoring 17 Nov 2026) ----------
   Dulu tiap usaha diserahkan ke unit di baris wilayahnya, sehingga satu kecamatan bisa dipegang dua
   unit. Sekarang tiap kecamatan (di luar Jawa: tiap kabupaten) dimiliki SATU unit, yaitu unit yang
   paling banyak usahanya di situ; semua usaha di kecamatan itu ikut unit tersebut. */
const kunciWilayah = (p) => p.w[1] + '|' + (p.kec || '');
const pemilik = new Map();
{
  const hitung = new Map();
  for (const p of semuaPelaku) {
    const m = hitung.get(kunciWilayah(p)) || new Map();
    m.set(p.w[2], (m.get(p.w[2]) || 0) + 1);
    hitung.set(kunciWilayah(p), m);
  }
  for (const [k, m] of hitung) pemilik.set(k, [...m.entries()].sort((a, b) => b[1] - a[1])[0][0]);
}
const unitKC = Object.fromEntries(W.map(w => [w[2], w[5]]));
const unitDari = (p) => pemilik.get(kunciWilayah(p)) || p.w[2];
for (const [k, unit] of pemilik) {
  const [kab, kec] = k.split('|');
  baris.push(`UPDATE pelaku SET unit_bri_terdekat = ${v(unit)}, kantor_penanganan = CASE lapisan WHEN 'L3' THEN ${v(unit)} WHEN 'L2' THEN ${v(unitKC[unit])} ELSE kantor_penanganan END
    WHERE kabupaten_kota = ${v(kab)} AND IFNULL(kecamatan, '') = ${v(kec)} AND lapisan <> 'L0';`);
}

/* Petugas per tingkat (mentoring 17 Nov 2026): usaha paling bawah dikerjakan Mantri unit, kios/toko
   dikerjakan RM atau AO cabang, distributor dikerjakan RM kantor wilayah. */
const RM_CABANG_UTAMA = 'Pengguna RM Cabang (contoh)';
const petugasKios = (kc) => kc === 'KC Karawang'
  ? pilih([RM_CABANG_UTAMA, RM_CABANG_UTAMA, 'AO Karawang 2 (contoh)'])
  : `AO ${kc.replace(/^KC /, '')} (contoh)`;
const pengerjaDari = new Map();

const kandidat = semuaPelaku.filter(p => p.lapisan === 'L2' || p.lapisan === 'L3');
let nr = 0;
for (const p of kandidat) {
  if (r() < .55) continue;
  const id = `R-${String(++nr).padStart(4, '0')}`;
  const umur = bulat(1, 70);
  const unit = unitDari(p);
  /* Di Unit Cilamaya ada tiga petugas, supaya rekap Kepala Unit berisi perbandingan. */
  const mantriUnit = unit === 'Unit Cilamaya'
    ? pilih([MANTRI_UTAMA, MANTRI_UTAMA, PETUGAS_LAIN[0], PETUGAS_LAIN[1]])
    : pilih(PETUGAS_LAIN);
  const mantri = p.lapisan === 'L2' ? petugasKios(unitKC[unit]) : mantriUnit;
  p.w = [p.w[0], p.w[1], p.lapisan === 'L2' ? unitKC[unit] : unit, ...p.w.slice(3)];
  pengerjaDari.set(p.id, mantri);
  const tgl = hariLalu(umur);
  const maju = r();
  let diterima = null, dikunjungi = null, rekening = null, debitur = null, plafon = null, keluar = null;
  if (umur > 2 && maju > .2) diterima = hariLalu(Math.max(0, umur - bulat(1, 3)));
  if (diterima && umur > 6 && maju > .45) dikunjungi = hariLalu(Math.max(0, umur - bulat(4, 10)));
  if (dikunjungi && maju > .68) rekening = hariLalu(Math.max(0, umur - bulat(10, 18)));
  if (rekening && maju > .87) { debitur = hariLalu(Math.max(0, umur - bulat(18, 28))); plafon = bulat(10, 50) * 1e6; }
  if (!dikunjungi && maju < .12) keluar = r() < .5 ? 'menolak' : 'tidak_layak';
  ins('rujukan', KOLOM_RUJUKAN, [id, p.id, p.w[2], mantri, tgl, diterima, dikunjungi, rekening, debitur, plafon, keluar]);

  ins('riwayat_tahap', KOLOM_TAHAP, [id, null, 'dirujuk', tgl + 'T08:00:00', 'daftar anchor', 'masuk dari daftar jaringan anchor']);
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

/* Distributor: dikerjakan RM kantor wilayah. Pengacak tersendiri supaya data lain tidak bergeser. */
{
  const rd = acak(5150);
  for (const p of semuaPelaku.filter(x => x.lapisan === 'L1')) {
    if (rd() < .3) continue;
    const id = `R-K${String(++nr).padStart(4, '0')}`;
    const rm = rd() < .5 ? 'RM Kanwil 1 (contoh)' : 'RM Kanwil 2 (contoh)';
    const umur = 5 + Math.floor(rd() * 50);
    ins('rujukan', KOLOM_RUJUKAN, [id, p.id, 'Kantor Wilayah', rm, hariLalu(umur), hariLalu(umur - 2),
      p.k ? hariLalu(Math.max(0, umur - 8)) : null, null, null, null, null]);
    pengerjaDari.set(p.id, rm);
  }
}

/* ---------- validasi ---------- */
const ALASAN = ['bukan jaringan resmi anchor', 'usaha tidak aktif lagi', 'alamat tidak ditemukan', 'pemilik menolak didata'];
const KOLOM_VALIDASI = ['id_validasi', 'id_pelaku', 'klaim_pelaku', 'skor_kemiripan_nama', 'hasil_cocok',
  'bukti_pendukung', 'status_izin_publik', 'tanggal_validasi', 'diputuskan_oleh', 'alasan_tidak_cocok'];
/* Pelaku yang sudah didatangi hampir selalu sudah dicocokkan, dan kebanyakan memang cocok:
   klaim palsu adalah pengecualian, bukan kebiasaan. Yang belum didatangi hanya sebagian
   yang sudah punya hasil pencocokan, dengan sebaran skor yang lebih lebar. */
let nv = 0;
for (const p of semuaPelaku) {
  if (r() > (p.k ? .95 : .55)) continue;
  const skor = p.k ? (r() < .78 ? bulat(90, 99) : bulat(55, 89)) : bulat(45, 99);
  const h = skor >= 90 ? 'cocok' : skor >= 70 ? 'perlu_ditinjau' : 'tidak_cocok';
  const diputus = h === 'perlu_ditinjau' && r() < .5 ? null : 'Cek nama otomatis';
  const sebutan = p.lapisan === 'L1' ? `${p.cfg.l1[0]} resmi`
    : p.lapisan === 'L2' ? `${p.cfg.l2[0]} resmi di bawah ${p.cfg.l1[0]}`
    : `pelanggan tetap ${p.cfg.l2[0].toLowerCase()} dalam`;
  ins('validasi', KOLOM_VALIDASI, [`V-${String(++nv).padStart(4, '0')}`, p.id,
    `Mengaku ${sebutan} jaringan ${p.cfg.anchor}`,
    skor, h, r() < .5 ? 'foto papan nama' : null, r() < .3 ? 'izin_terdaftar' : null,
    hariLalu(bulat(0, 60)) + 'T09:00:00', diputus,
    h === 'tidak_cocok' && diputus ? pilih(ALASAN) : null]);
}

/* ---------- catatan risiko per nasabah ----------
   Hanya ditulis tim Risk (mentoring 4, 9 Des 2026), dari data nasabah akhir bulan. Dulu data contoh
   berisi "catatan mantri: penjualan turun"; Mas Dio menilai Mantri atau RM tidak mungkin menulis
   keburukan nasabahnya sendiri. Jumlah panggilan r() dijaga sama supaya data lain tidak berubah. */
const KOLOM_SINYAL = ['id_pelaku', 'jenis', 'nilai', 'aktif_sejak', 'sumber', 'keterangan', 'oleh', 'dicatat'];
const CATATAN_RISK = [
  ['kualitas_memburuk', 'angsuran bulan lalu belum dibayar per akhir bulan'],
  ['kol_dpk', 'tunggakan 31–90 hari pada data akhir bulan'],
  ['kualitas_memburuk', 'pembayaran mundur dua bulan berturut-turut'],
  ['percaloan', 'ada laporan pengajuan lewat perantara berbayar'],
  ['kol_kl', 'tunggakan lebih dari 90 hari'],
  ['indikasi_fraud', 'identitas pemilik berbeda dengan data anchor, sedang diperiksa'],
];
let nCatatan = 0;
const catatRisk = (id, umur) => { const [j, k] = CATATAN_RISK[nCatatan++ % CATATAN_RISK.length];
  ins('sinyal_risiko', KOLOM_SINYAL, [id, j, null, hariLalu(umur), 'internal', k, 'Pengguna Risk (contoh)', hariLalu(umur) + 'T16:00:00']); };
for (const p of semuaPelaku) {
  if (p.lapisan === 'L2' && r() < .12) catatRisk(p.id, bulat(0, 40));
  if (p.lapisan === 'L1' && r() < .2) catatRisk(p.id, bulat(0, 50));
}
ins('sinyal_risiko', KOLOM_SINYAL.slice(0, 6), [null, 'tekanan_sektor', 24, hariLalu(5), 'publik',
  'Pertumbuhan penjualan eceran melambat: 0,6% yoy pada September, dari 1,3% pada Agustus']);
ins('sinyal_risiko', KOLOM_SINYAL.slice(0, 6), [null, 'tekanan_sektor', 31, hariLalu(11), 'publik',
  'PDB pertanian hanya tumbuh 0,46% yoy pada triwulan III, jauh di bawah ekonomi nasional 5,47%']);

/* ---------- riwayat telat bayar: ANGKA CONTOH (keputusan Rafi 18 Nov 2026) ----------
   Pengganti kolektibilitas: berapa hari telat bayar, dari laporan berkala yang diunggah pengelola
   risiko. Dua periode supaya yang memburuk terlihat. Sebagian besar tepat waktu. */
const BULAN_INI = new Date().toISOString().slice(0, 7);
const bulanLalu = (n) => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - n); return d.toISOString().slice(0, 7); };
{
  const rs = acak(3001);
  const porsiPunya = { L1: .6, L2: .42, L3: .22 };
  const sisa = { L1: [400e6, 4e9], L2: [20e6, 350e6], L3: [3e6, 30e6] };
  const telatAwal = () => { const x = rs(); return x < .78 ? 0 : x < .9 ? 1 + Math.floor(rs() * 30) : x < .94 ? 31 + Math.floor(rs() * 30)
    : x < .96 ? 61 + Math.floor(rs() * 30) : 91 + Math.floor(rs() * 120); };
  const KOLOM_BAYAR = ['id_pelaku', 'periode', 'hari_telat', 'sisa_pinjaman_rp', 'diunggah', 'diunggah_oleh'];
  for (const p of semuaPelaku) {
    if (rs() > porsiPunya[p.lapisan]) continue;
    const [lo, hi] = sisa[p.lapisan];
    const pinjaman = Math.round((lo + rs() * (hi - lo)) / 1e5) * 1e5;
    const lalu = telatAwal();
    const x = rs();
    const kini = lalu === 0 ? (x < .9 ? 0 : 1 + Math.floor(rs() * 25)) : x < .45 ? lalu + 30 : x < .75 ? lalu : 0;
    ins('riwayat_bayar', KOLOM_BAYAR, [p.id, bulanLalu(2), lalu, pinjaman, hariLalu(35), 'Pengguna Risk (contoh)']);
    ins('riwayat_bayar', KOLOM_BAYAR, [p.id, bulanLalu(1), kini, Math.round(pinjaman * .95), hariLalu(5), 'Pengguna Risk (contoh)']);
  }
}

/* ---------- tidak ada kunjungan tanpa petugas (mentoring 4, 9 Des 2026) ----------
   Mas Dio menemukan usaha berstatus "belum ada petugas" yang sudah didatangi dan dinilai layak.
   Setiap usaha yang sudah didatangi kini punya rujukan dengan nama petugasnya. Deret acak sendiri. */
{
  const rf = acak(7171);
  const pilihF = (a) => a[Math.floor(rf() * a.length)];
  let nf = 0;
  for (const p of semuaPelaku) {
    if (!p.k || (p.lapisan !== 'L2' && p.lapisan !== 'L3') || pengerjaDari.has(p.id)) continue;
    const unit = unitDari(p);
    const mantri = p.lapisan === 'L2'
      ? (unitKC[unit] === 'KC Karawang' ? pilihF([RM_CABANG_UTAMA, 'AO Karawang 2 (contoh)']) : `AO ${unitKC[unit].replace(/^KC /, '')} (contoh)`)
      : unit === 'Unit Cilamaya' ? pilihF([MANTRI_UTAMA, PETUGAS_LAIN[0]]) : pilihF(PETUGAS_LAIN);
    pengerjaDari.set(p.id, mantri);
    const umur = 8 + Math.floor(rf() * 40), id = `R-K${String(++nf).padStart(4, '0')}`;
    const kantor = p.lapisan === 'L2' ? unitKC[unit] : unit;
    ins('rujukan', KOLOM_RUJUKAN, [id, p.id, kantor, mantri, hariLalu(umur), hariLalu(umur - 1), hariLalu(Math.max(0, umur - 6)), null, null, null, null]);
    ins('riwayat_tahap', KOLOM_TAHAP, [id, null, 'ditugaskan', hariLalu(umur - 1) + 'T09:00:00', kantor, `ditugaskan ke ${mantri.replace(' (contoh)', '')}`]);
  }
  /* Contoh alur baru: dua kios KC Karawang sudah diserahkan Pimpinan Cabang ke Unit Cilamaya dan
     menunggu Kepala Unit menunjuk Mantri. */
  const keUnit = semuaPelaku.filter(p => p.lapisan === 'L2' && !p.k && !pengerjaDari.has(p.id) && unitDari(p) === 'Unit Cilamaya').slice(-2);
  keUnit.forEach(p => { p.keUnit = true; });
  keUnit.forEach((p, i) => {
    const id = `R-U${String(i + 1).padStart(3, '0')}`;
    ins('rujukan', KOLOM_RUJUKAN, [id, p.id, 'Unit Cilamaya', null, hariLalu(3 + i), null, null, null, null, null, null]);
    ins('riwayat_tahap', KOLOM_TAHAP, [id, null, 'diserahkan_unit', hariLalu(3 + i) + 'T10:00:00', 'Pengguna Pimpinan Cabang (contoh)',
      'diserahkan ke Unit Cilamaya, menunggu Kepala Unit menunjuk Mantri']);
  });
}

/* ---------- penilaian layak (mentoring 17 Nov 2026) dan titik GPS kunjungan ----------
   Petugas menilai layak atau tidak sesudah kunjungan; pemutus memeriksa silang. Satu petugas di
   Unit Cilamaya sengaja hampir selalu menilai tidak layak, supaya tanda janggal di Kinerja petugas
   bisa diperlihatkan. */
const ALASAN_LAYAK = ['pernah telat bayar di tempat lain', 'masih ada tunggakan pinjaman', 'pinjaman di tempat lain sudah tinggi',
  'kapasitas bayar tidak cukup', 'usaha belum cukup lama', 'dokumen usaha tidak lengkap', 'skala usaha tidak sesuai segmen',
  'pemilik tidak berminat'];
const PETUGAS_JANGGAL = PETUGAS_LAIN[1];
/* Tugas petugas janggal di Unit Cilamaya dibuat sudah didatangi, supaya polanya terlihat di Kinerja. */
for (const p of semuaPelaku) {
  if (pengerjaDari.get(p.id) === PETUGAS_JANGGAL && unitDari(p) === 'Unit Cilamaya' && p.lapisan === 'L3' && !p.k) {
    p.k = true;
    baris.push(`UPDATE pelaku SET sudah_dikunjungi = 1 WHERE id_pelaku = ${v(p.id)};`);
  }
}
const pemutusDari = (p) => {
  if (p.lapisan === 'L1') return 'Pengguna RO (contoh)';
  const unit = unitDari(p);
  if (p.lapisan === 'L2') return unitKC[unit] === 'KC Karawang' ? 'Pengguna Pimpinan Cabang (contoh)' : `Pimpinan ${unitKC[unit]} (contoh)`;
  return unit === 'Unit Cilamaya' ? 'Pengguna Kepala Unit (contoh)' : `Kepala ${unit} (contoh)`;
};
{
  const rp = acak(4242);
  const KOLOM_NILAI = ['id_pelaku', 'layak', 'alasan', 'oleh', 'waktu', 'status', 'pemutus', 'waktu_putus', 'catatan_pemutus', 'layak_awal'];
  const PERTANYAAN = ['Mohon dicek lagi: menurut daftar anchor belanjanya rutin tiap bulan.', 'Foto belum memperlihatkan papan usaha, mohon dilengkapi.',
    'Alasannya belum jelas, mohon dijelaskan saat kunjungan ulang.'];
  const gps = [];
  for (const p of semuaPelaku) {
    if (!p.k || p.lapisan === 'L1') continue;
    const oleh = pengerjaDari.get(p.id) || 'Petugas unit (contoh)';
    if (rp() < (oleh === PETUGAS_JANGGAL ? .2 : .62)) gps.push(p.id);
    if (rp() > .88) continue;
    const layak = rp() < (oleh === PETUGAS_JANGGAL ? .1 : .68) ? 1 : 0;
    const x = rp();
    const status = x < .62 ? 'disahkan' : x < .87 ? 'menunggu' : x < .94 ? 'cek_ulang' : 'diubah';
    const akhir = status === 'diubah' ? 1 - layak : layak;
    const waktu = hariLalu(1 + Math.floor(rp() * 40)) + 'T10:00:00';
    ins('penilaian', KOLOM_NILAI, [p.id, akhir, akhir ? null : ALASAN_LAYAK[Math.floor(rp() * ALASAN_LAYAK.length)], oleh, waktu, status,
      status === 'menunggu' ? null : pemutusDari(p), status === 'menunggu' ? null : hariLalu(Math.floor(rp() * 3)) + 'T15:00:00',
      status === 'cek_ulang' ? PERTANYAAN[Math.floor(rp() * PERTANYAAN.length)] : status === 'diubah' ? 'Sesudah dicek ulang ke anchor dan riwayat bayarnya, penilaian diubah.' : null,
      status === 'diubah' ? layak : null]);
  }
  for (let i = 0; i < gps.length; i += 200)
    baris.push(`UPDATE pelaku SET lokasi = 'gps' WHERE id_pelaku IN (${gps.slice(i, i + 200).map(v).join(',')});`);

  /* Klaim potensi dari lapangan (usulan RM atau Mantri): belum diverifikasi, jadi nilai resminya
     kosong. Tiga di antaranya jauh di atas usaha sejenis, supaya antrean verifikasi berisi contoh. */
  /* Usulan lapangan berarti pengusulnya sudah datang: kios oleh RM Cabang, usaha paling bawah oleh Mantri Cilamaya. */
  const calonKlaim = semuaPelaku.filter(p => !p.k && !p.keUnit && p.nilai && unitKC[unitDari(p)] === 'KC Karawang'
    && (p.lapisan === 'L2' || (p.lapisan === 'L3' && unitDari(p) === 'Unit Cilamaya'))).slice(0, 9);
  /* Diukur dari nilai tengah usaha sejenis (rantai dan tingkat yang sama), sama seperti di aplikasi. */
  const tengah = (p) => { const d = semuaPelaku.filter(x => x.cfg.id === p.cfg.id && x.lapisan === p.lapisan && x.nilai).map(x => x.nilai).sort((a, b) => a - b);
    return d[Math.floor(d.length / 2)]; };
  calonKlaim.forEach((p, i) => {
    const faktor = i < 3 ? 4.5 + i * 1.5 : .6 + rp() * .8;
    const pengusul = p.lapisan === 'L2' ? RM_CABANG_UTAMA : MANTRI_UTAMA, tgl = hariLalu(2 + i);
    baris.push(`UPDATE pelaku SET asal_nilai = 'klaim', nilai_klaim_rp = ${Math.round(tengah(p) * faktor / 1e5) * 1e5}, nilai_pembelian_rp = NULL,
      sumber_masuk = 'usulan_lapangan', dimasukkan_oleh = ${v(pengusul)}, dimasukkan = ${v(tgl + 'T09:00:00')}, sudah_dikunjungi = 1, lokasi = 'gps'
      WHERE id_pelaku = ${v(p.id)};`);
    ins('rujukan', KOLOM_RUJUKAN, ['RJ-KLAIM-' + (i + 1), p.id, p.lapisan === 'L2' ? 'KC Karawang' : unitDari(p), pengusul, tgl, tgl, tgl, null, null, null, null]);
    ins('riwayat_tahap', KOLOM_TAHAP, ['RJ-KLAIM-' + (i + 1), null, 'dikunjungi', tgl + 'T09:00:00', pengusul, 'diusulkan dari lapangan']);
  });
}

/* ---------- indikator publik ----------
   SATU-SATUNYA angka sungguhan di basis data ini. Diambil dari rilis Bank Indonesia dan BPS,
   diakses 16 November 2026. Semua yang lain adalah angka contoh.
   Dipakai angka yang SUDAH TERJADI, bukan perkiraan. Karena itu penjualan eceran memakai
   September (realisasi 0,6% yoy); angka Oktober yang beredar (+1,0% yoy ke level 221,8)
   masih perkiraan Bank Indonesia. */
const KOLOM_IND = ['kode', 'nama', 'nilai', 'satuan', 'periode', 'arah', 'sumber_judul', 'sumber_url', 'tanggal_akses', 'keadaan'];
const BI_SK = 'https://www.bi.go.id/id/publikasi/laporan/Default.aspx?id=survei-konsumen';
const BI_SPE = 'https://www.bi.go.id/id/publikasi/laporan/Default.aspx?id=survei-penjualan-eceran';
const BPS = 'https://www.bps.go.id/id/pressrelease';
const DIAKSES = '2026-11-16';
ins('indikator_publik', KOLOM_IND, ['ikk', 'Indeks Keyakinan Konsumen', 119.9, 'indeks', 'Okt 2026', 'naik',
  'Survei Konsumen Bank Indonesia · rilis 9 Nov 2026 (Sep: 118,1)', BI_SK, DIAKSES, 'publik']);
ins('indikator_publik', KOLOM_IND, ['penjualan_eceran', 'Pertumbuhan penjualan eceran', 0.6, '% yoy', 'Sep 2026', 'turun',
  'Survei Penjualan Eceran Bank Indonesia · rilis 11 Nov 2026 (Agu: 1,3%)', BI_SPE, DIAKSES, 'publik']);
ins('indikator_publik', KOLOM_IND, ['pdb_pertanian', 'PDB pertanian, kehutanan, perikanan', 0.46, '% yoy', 'Tw III 2026', null,
  'Berita Resmi Statistik BPS · rilis 5 Nov 2026 (ekonomi nasional 5,47%)', BPS, DIAKSES, 'publik']);
ins('indikator_publik', KOLOM_IND, ['nilai_tukar_petani', 'Nilai Tukar Petani', 132.60, 'indeks', 'Okt 2026', 'naik',
  'Berita Resmi Statistik BPS · rilis Nov 2026 (Sep: 131,11)', BPS, DIAKSES, 'publik']);

/* ---------- unit BRI contoh: satu unit per kabupaten di daftar wilayah ---------- */
{
  const sudahAda = new Set();
  for (const w of W) {
    if (sudahAda.has(w[2])) continue;
    sudahAda.add(w[2]);
    ins('unit_bri', ['nama_unit', 'kantor_cabang', 'kode_wilayah', 'kabupaten_kota', 'provinsi', 'lat', 'lng', 'dibuat_oleh'],
      [w[2], w[5], w[0], w[1], w[6], w[3], w[4], 'data contoh']);
  }
}

/* ---------- wilayah kerja: disisipkan sesudah unit_bri karena menunjuk ke sana ---------- */
for (const [k, unit] of pemilik) {
  const [kab, kec] = k.split('|');
  ins('wilayah_kerja', ['kabupaten_kota', 'kecamatan', 'nama_unit', 'diubah', 'diubah_oleh'], [kab, kec, unit, hariLalu(30), 'data contoh']);
}

/* ---------- pengguna contoh ---------- */
const KOLOM_USER = ['id_pengguna', 'nama', 'jabatan', 'peran', 'pin', 'lingkup_wilayah', 'lingkup_unit', 'lingkup_principal', 'lingkup_rantai',
  'lingkup_cabang', 'aktif', 'berlaku_sampai', 'alasan_nonaktif', 'dibuat', 'tampil_masuk'];
/* Nama pengguna sengaja jelas-jelas fiktif. lingkup_rantai kosong berarti semua rantai.
   Akun contoh utama berlaku setahun supaya prototype tidak terkunci sendiri saat dipresentasikan. */
const hariDepan = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };
const wilayahRo = [...new Set(W.map(w => w[1]))].slice(0, 5).join('|');
const akun = (id, nama, jabatan, peran, pin, lw, lu, lp, lr, lc, opsi = {}) => ins('pengguna', KOLOM_USER,
  [id, nama, jabatan, peran, pin, lw, lu, lp, lr, lc, opsi.aktif ?? 1, opsi.berlaku ?? hariDepan(365), opsi.alasan ?? null,
    hariLalu(opsi.umur ?? 60), opsi.tampil ?? 1]);
akun('u-principal', 'Pengguna Anchor (contoh)', 'Perwakilan anchor', 'PRINCIPAL', '417203', null, null, 'R-PUPUK-A0', 'R-PUPUK', null);
akun('u-rmcb', 'Pengguna RM CB (contoh)', 'RM Corporate Banking', 'RM_CB', '528614', null, null, null, null, null);
akun('u-ro', 'Pengguna RO (contoh)', 'Kantor Wilayah Jawa Barat', 'RO', '630925', wilayahRo, null, null, null, null);
akun('u-cabang', 'Pengguna Pimpinan Cabang (contoh)', 'Pimpinan Cabang Karawang', 'CABANG', '385160', null, null, null, null, 'KC Karawang');
akun('u-rmcabang', RM_CABANG_UTAMA, 'RM Cabang Karawang', 'RM_CABANG', '296481', null, null, null, null, 'KC Karawang');
akun('u-kaunit', 'Pengguna Kepala Unit (contoh)', 'Kepala Unit Cilamaya', 'KEPALA_UNIT', '741836', null, 'Unit Cilamaya', null, null, null);
akun('u-mantri', 'Pengguna Mantri (contoh)', 'Mantri Unit Cilamaya', 'MANTRI', '852947', null, 'Unit Cilamaya', null, null, null);
/* Tim Risk bekerja per cabang (mentoring 4, 9 Des 2026). */
akun('u-risk', 'Pengguna Risk (contoh)', 'Pengelola risiko KC Karawang', 'RISK', '963158', null, null, null, null, 'KC Karawang');
akun('u-admin', 'Admin Dashboard (contoh)', 'Pengelola dashboard', 'ADMIN', '174269', null, null, null, null, null);
/* Petugas lain (tidak tampil di halaman masuk): masa berlaku beragam, satu sudah dinonaktifkan,
   supaya layar Akun petugas punya contoh "akan habis" dan "nonaktif". */
akun('u-pl2', PETUGAS_LAIN[0], 'Mantri Unit Cilamaya', 'MANTRI', '517742', null, 'Unit Cilamaya', null, null, null, { berlaku: hariDepan(9), tampil: 0, umur: 81 });
akun('u-pl3', PETUGAS_LAIN[1], 'Mantri Unit Cilamaya', 'MANTRI', '628153', null, 'Unit Cilamaya', null, null, null, { berlaku: hariDepan(52), tampil: 0, umur: 38 });
akun('u-ao2', 'AO Karawang 2 (contoh)', 'AO Cabang Karawang', 'RM_CABANG', '739264', null, null, null, null, 'KC Karawang', { berlaku: hariDepan(23), tampil: 0, umur: 67 });
akun('u-lama', 'Petugas Lama (contoh)', 'Mantri Unit Cilamaya', 'MANTRI', '840375', null, 'Unit Cilamaya', null, null, null,
  { aktif: 0, berlaku: hariLalu(12), alasan: 'pindah tugas ke unit lain', tampil: 0, umur: 200 });

/* ---------- ambang & bobot: USULAN TIM, BELUM DIKALIBRASI ---------- */
const PENGATURAN = [
  ['bobot_lama_usaha', '0.2', 'Bobot lama usaha pada nilai prioritas', 'prioritas', 'bobot 0–1'],
  ['bobot_frekuensi', '0.3', 'Bobot kerapnya belanja pada nilai prioritas', 'prioritas', 'bobot 0–1'],
  ['bobot_volume', '0.5', 'Bobot besarnya belanja pada nilai prioritas', 'prioritas', 'bobot 0–1'],
  ['acuan_lama_usaha', '15', 'Lama usaha yang sudah dianggap mapan', 'prioritas', 'tahun'],
  ['prioritas_hijau', '70', 'Batas nilai untuk "layak didahulukan"', 'prioritas', 'nilai 0–100'],
  ['prioritas_kuning', '40', 'Batas nilai untuk "masih bisa dipertimbangkan"', 'prioritas', 'nilai 0–100'],
  ['ambang_cocok', '90', 'Kemiripan nama yang langsung dianggap cocok', 'validasi', 'nilai 0–100'],
  ['ambang_tinjau', '70', 'Kemiripan nama yang masih perlu dicek orang', 'validasi', 'nilai 0–100'],
  ['tenggat_kunjungan', '10', 'Batas waktu kunjungan sejak calon nasabah diterima kantor', 'pipeline', 'hari'],
  ['batas_mangkrak', '30', 'Lama tanpa kemajuan sebelum disebut macet', 'pipeline', 'hari'],
  ['ambang_klaim', '3', 'Klaim potensi dari lapangan perlu diverifikasi bila lebih dari ... kali nilai tengah usaha sejenis', 'potensi', 'kali'],
  ['masa_berlaku_akun', '90', 'Masa berlaku akun petugas sebelum harus dikonfirmasi atasannya', 'akun', 'hari'],
  ['tampilkan_pin_masuk', '1', 'Tampilkan daftar PIN contoh di halaman masuk (1 = ya, 0 = tidak)', 'masuk', '1 atau 0'],
  ['cakupan_hijau', '80', 'Data dianggap lengkap (hijau) mulai', 'peta', '%'],
  ['cakupan_kuning', '50', 'Data dianggap cukup (kuning) mulai', 'peta', '%'],
  ['kesegaran_hijau', '30', 'Data dianggap baru (hijau) bila diperbarui dalam', 'peta', 'hari'],
  ['kesegaran_kuning', '90', 'Data dianggap mulai lama (kuning) bila diperbarui dalam', 'peta', 'hari'],
  ['porsi_bri_hijau', '70', 'Transaksi lewat BRI dianggap baik (hijau) mulai', 'kebocoran', '%'],
  ['porsi_bri_kuning', '40', 'Transaksi lewat BRI dianggap cukup (kuning) mulai', 'kebocoran', '%'],
  ['sinyal_hijau', '5', 'Usaha bercatatan dianggap aman (hijau) bila di bawah', 'risiko', '%'],
  ['sinyal_kuning', '15', 'Usaha bercatatan perlu diwaspadai (kuning) bila di bawah', 'risiko', '%'],
  ['konsentrasi_hijau', '25', 'Pinjaman menumpuk di satu distributor: aman bila di bawah', 'risiko', '%'],
  ['konsentrasi_kuning', '40', 'Pinjaman menumpuk di satu distributor: waspada bila di bawah', 'risiko', '%'],
  ['berantai_hijau', '30', 'Nilai risiko jaringan: aman bila di bawah', 'risiko', '0–100'],
  ['berantai_kuning', '60', 'Nilai risiko jaringan: waspada bila di bawah', 'risiko', '0–100'],
  ['bobot_tunggakan_l3', '0.4', 'Bobot tunggakan usaha paling bawah (petani, warung)', 'risiko', 'bobot'],
  ['bobot_tunggakan_l2', '0.3', 'Bobot tunggakan pengecer (kios, toko, grosir)', 'risiko', 'bobot'],
  ['bobot_transaksi_l1', '0.2', 'Bobot turunnya transaksi distributor', 'risiko', 'bobot'],
  ['bobot_tekanan_sektor', '0.1', 'Bobot kondisi ekonomi sektornya', 'risiko', 'bobot'],
];
for (const p of PENGATURAN) baris.push(
  `INSERT OR IGNORE INTO pengaturan (kunci,nilai,label,kelompok,satuan) VALUES (${p.map(v).join(',')});`);

baris.splice(posisiRantai, 0, ...barisRantai);
writeFileSync(join(AKAR, 'seed.sql'), baris.join('\n') + '\n', 'utf8');
console.log(`seed.sql dibuat: ${baris.length} pernyataan · ${RANTAI.length} rantai · ${nr} riwayat rujukan · ${nv} validasi`);
const tanpaBatas = Object.entries(cachePoligon).filter(([, g]) => !g).map(([k]) => k);
if (tanpaBatas.length) console.log(`  PERHATIAN: titik pusat ${tanpaBatas.join(', ')} jatuh di luar batas kabupaten mana pun`);
for (const h of hasil)
  console.log(`  ${h.c.nama.padEnd(20)} ${String(h.terpetakan).padStart(4)} pelaku · ${h.L1.length} ${h.c.l1[0]}, ${h.L2.length} ${h.c.l2[0]}, ${h.L3.length} ${h.c.l3[0]} · ${h.provinsi} provinsi · ${h.c.status}`);
