/* Membuat seed.sql berisi DATA CONTOH. Jalankan ulang bila tanggalnya sudah terlalu mundur:
     node tools/buat-seed.mjs

   Lima rantai distribusi se-Indonesia (keputusan Rafi, 16 Nov 2026). Nama anchornya perusahaan
   sungguhan, tetapi SELURUH jaringan di bawahnya karangan: nama distributor, kios, volume, lama
   usaha, dan status kunjungan. Karena itu nama anchor ditulis "(ilustrasi)", dan tidak satu pun
   dinyatakan sebagai nasabah BRI.

   status_data menjelaskan DARI MANA daftar pelaku yang sungguhan akan diambil, bukan apakah
   datanya ada di purwarupa (di purwarupa, kelima rantai terisi angka contoh):
     terbuka   daftar pelakunya terbuka untuk umum            -> Pupuk Kujang
     sebagian  sebagian dari sumber umum, sisanya dari anchor -> Bio Farma (apotek wajib berizin)
     menunggu  seluruh daftarnya harus diminta ke anchor       -> Semen Gresik, Wings, Astra Agro */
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
  ['3173', 'Kota Jakarta Pusat', 'Unit Senen', -6.176, 106.843, 'KC Jakarta Senen', 'DKI Jakarta'],
  ['3172', 'Kota Jakarta Timur', 'Unit Cakung', -6.192, 106.945, 'KC Jakarta Cakung', 'DKI Jakarta'],
  ['3324', 'Kabupaten Kendal', 'Unit Weleri', -6.955, 110.072, 'KC Kendal', 'Jawa Tengah'],
  ['3313', 'Kabupaten Karanganyar', 'Unit Karangpandan', -7.605, 111.050, 'KC Karanganyar', 'Jawa Tengah'],
  ['3327', 'Kabupaten Pemalang', 'Unit Comal', -6.891, 109.527, 'KC Pemalang', 'Jawa Tengah'],
  ['3374', 'Kota Semarang', 'Unit Pedurungan', -6.990, 110.460, 'KC Semarang', 'Jawa Tengah'],
  ['3404', 'Kabupaten Sleman', 'Unit Godean', -7.765, 110.295, 'KC Sleman', 'DI Yogyakarta'],
  ['3525', 'Kabupaten Gresik', 'Unit Driyorejo', -7.357, 112.630, 'KC Gresik', 'Jawa Timur'],
  ['3523', 'Kabupaten Tuban', 'Unit Kerek', -6.930, 111.950, 'KC Tuban', 'Jawa Timur'],
  ['3515', 'Kabupaten Sidoarjo', 'Unit Krian', -7.413, 112.580, 'KC Sidoarjo', 'Jawa Timur'],
  ['3522', 'Kabupaten Bojonegoro', 'Unit Kapas', -7.180, 111.900, 'KC Bojonegoro', 'Jawa Timur'],
  ['3509', 'Kabupaten Jember', 'Unit Tanggul', -8.166, 113.470, 'KC Jember', 'Jawa Timur'],
  ['3578', 'Kota Surabaya', 'Unit Rungkut', -7.325, 112.770, 'KC Surabaya', 'Jawa Timur'],
  ['5103', 'Kabupaten Badung', 'Unit Mengwi', -8.545, 115.176, 'KC Denpasar', 'Bali'],
  ['5271', 'Kota Mataram', 'Unit Cakranegara', -8.590, 116.130, 'KC Mataram', 'Nusa Tenggara Barat'],
  ['1171', 'Kota Banda Aceh', 'Unit Lambaro', 5.548, 95.330, 'KC Banda Aceh', 'Aceh'],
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
  ['6106', 'Kabupaten Ketapang', 'Unit Ketapang', -1.853, 109.976, 'KC Ketapang', 'Kalimantan Barat'],
  ['6171', 'Kota Pontianak', 'Unit Sungai Raya', -0.040, 109.340, 'KC Pontianak', 'Kalimantan Barat'],
  ['6202', 'Kabupaten Kotawaringin Timur', 'Unit Sampit', -2.533, 112.950, 'KC Sampit', 'Kalimantan Tengah'],
  ['6207', 'Kabupaten Seruyan', 'Unit Kuala Pembuang', -3.390, 112.560, 'KC Seruyan', 'Kalimantan Tengah'],
  ['6310', 'Kabupaten Tanah Bumbu', 'Unit Batulicin', -3.439, 115.976, 'KC Batulicin', 'Kalimantan Selatan'],
  ['6371', 'Kota Banjarmasin', 'Unit Banjarmasin Timur', -3.320, 114.600, 'KC Banjarmasin', 'Kalimantan Selatan'],
  ['6403', 'Kabupaten Kutai Kartanegara', 'Unit Tenggarong', -0.420, 116.990, 'KC Tenggarong', 'Kalimantan Timur'],
  ['6472', 'Kota Samarinda', 'Unit Samarinda Seberang', -0.502, 117.153, 'KC Samarinda', 'Kalimantan Timur'],
  ['7203', 'Kabupaten Morowali', 'Unit Bungku', -2.530, 121.970, 'KC Morowali', 'Sulawesi Tengah'],
  ['7308', 'Kabupaten Bone', 'Unit Watampone', -4.538, 120.330, 'KC Bone', 'Sulawesi Selatan'],
  ['7317', 'Kabupaten Luwu', 'Unit Belopa', -3.380, 120.350, 'KC Luwu', 'Sulawesi Selatan'],
  ['7371', 'Kota Makassar', 'Unit Panakkukang', -5.150, 119.440, 'KC Makassar', 'Sulawesi Selatan'],
  ['7171', 'Kota Manado', 'Unit Tuminting', 1.480, 124.850, 'KC Manado', 'Sulawesi Utara'],
  ['8171', 'Kota Ambon', 'Unit Ambon', -3.695, 128.190, 'KC Ambon', 'Maluku'],
  ['9471', 'Kota Jayapura', 'Unit Abepura', -2.600, 140.680, 'KC Jayapura', 'Papua'],
];
const W = WILAYAH;
const wilayahDi = (provinsi) => W.filter(w => provinsi.includes(w[6]));

/* Petugas lapangan pada data contoh. Nama dibuat fiktif. "Pengguna Mantri (contoh)" hanya
   ditugaskan di Unit Cilamaya, supaya lingkup peran Mantri tidak melompat ke Papua. */
const MANTRI_UTAMA = 'Pengguna Mantri (contoh)';
const PETUGAS_LAIN = ['Petugas Lapangan 2 (contoh)', 'Petugas Lapangan 3 (contoh)',
  'Petugas Lapangan 4 (contoh)', 'Petugas Lapangan 5 (contoh)'];
const KANTOR_RO = 'RO pilot · Komersial';

const KOLOM_PELAKU = ['id_pelaku', 'id_rantai', 'lapisan', 'nama_badan_usaha', 'nib_atau_npwp', 'alamat', 'lat', 'lng',
  'kode_wilayah', 'kabupaten_kota', 'provinsi', 'induk_pelaku', 'unit_bri_terdekat', 'status_nasabah_bri',
  'dasar_pemrosesan', 'tanggal_pembaruan_data', 'tahun_berdiri', 'frekuensi_pembelian',
  'volume_pembelian_ton', 'nilai_pembelian_rp', 'kantor_penanganan', 'sudah_dikunjungi'];

function baruPelaku(o) {
  const volume = o.volume === null ? null : Math.round(o.volume * 10) / 10;
  const geser = o.lapisan === 'L0' ? 0 : .07;   // anchor diletakkan persis, sisanya disebar ±4 km
  ins('pelaku', KOLOM_PELAKU, [
    o.id, o.rantai, o.lapisan, o.nama,
    o.lapisan === 'L3' ? null : `NIB ${8100000000 + bulat(0, 8999999)}`,
    `Jl. ${pilih(['Raya Industri', 'Pahlawan', 'Melati', 'Kenanga', 'Raya Bakti', 'Pasar Baru', 'Merdeka', 'Sudirman'])} No. ${bulat(1, 90)}, ${o.w[1]}`,
    +(o.w[3] + (r() - .5) * geser).toFixed(5), +(o.w[4] + (r() - .5) * geser).toFixed(5),
    o.w[0], o.w[1], o.w[6], o.induk, o.w[2], o.status, o.dasar, hariLalu(o.umurData),
    o.tahun, o.frekuensi === null ? null : Math.round(o.frekuensi * 10) / 10,
    volume, volume === null || o.harga === null ? null : Math.round(volume * o.harga),
    o.kantor, o.dikunjungi ? 1 : 0,
  ]);
}

const JAWA = ['Jawa Barat', 'Banten', 'DKI Jakarta', 'Jawa Tengah', 'DI Yogyakarta', 'Jawa Timur'];
const SEMUA_PROVINSI = [...new Set(W.map(w => w[6]))];

/* ================= lima rantai =================
   Sebutan pendek lapisan memakai bahasa sehari-hari (arahan coach 16 Nov 2026);
   istilah resminya tetap ditulis di nama lapisan supaya tidak hilang. */
const RANTAI = [
  {
    id: 'R-PUPUK', nama: 'Pupuk Kujang', anchor: 'PT Pupuk Kujang (ilustrasi)', sektor: 'Pupuk bersubsidi',
    lokasiAnchor: ['3215', 'Kabupaten Karawang', 'Unit Cikampek', -6.418, 107.458, 'KC Karawang', 'Jawa Barat'],
    provinsi: ['Jawa Barat', 'Banten'],
    l1: ['Distributor', 'Pelaku Usaha Distribusi (PUD)', KANTOR_RO],
    l2: ['Kios', 'Penerima Pupuk pada Titik Serah (PPTS)', 'Kantor cabang'],
    l3: ['Petani', 'Petani dan kelompok tani', 'BRI Unit'],
    status: 'terbuka',
    sumber: 'Pupuk Indonesia, Kementan (e-Alokasi, e-RDKK), SK Alokasi per kabupaten',
    catatan: 'Dikerjakan lebih dulu karena daftar distributor dan kiosnya terbuka untuk umum, '
      + 'jadi bisa dipetakan tanpa data internal bank.',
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
    provinsi: ['Jawa Timur', 'Jawa Tengah', 'DI Yogyakarta', 'Bali', 'Nusa Tenggara Barat',
      'Kalimantan Selatan', 'Sulawesi Selatan'],
    l1: ['Distributor', 'Distributor resmi semen', KANTOR_RO],
    l2: ['Toko', 'Toko bangunan', 'Kantor cabang'],
    l3: ['Pemborong', 'Pemborong dan tukang', 'BRI Unit'],
    status: 'menunggu',
    sumber: 'Daftar distributor dan toko bangunan hanya dipegang anchor; tidak ada daftar resmi yang terbuka',
    catatan: 'Ujung rantainya toko bangunan dan pemborong, yang banyak di antaranya usaha mikro. '
      + 'Berbeda dengan kios pupuk, daftarnya harus diminta ke anchor.',
    tahunAnchor: 1957, harga: 1150000, satuan: 'ton', awalanL1: 'PT ',
    jumlahL1: 12, targetL2: 150, rentangL3: [0, 1],
    namaL1: ['Graha Semen Perkasa', 'Mitra Bangun Nusantara', 'Karya Beton Sejahtera', 'Sentosa Bangun Jaya',
      'Adi Semen Mandiri', 'Bumi Konstruksi Utama', 'Tirta Bangun Lestari', 'Pilar Nusa Perkasa',
      'Cipta Beton Abadi', 'Wira Bangun Persada', 'Kokoh Sarana Niaga', 'Puncak Bangun Sentosa'],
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
    provinsi: SEMUA_PROVINSI,
    l1: ['Distributor', 'Distributor wilayah', KANTOR_RO],
    l2: ['Grosir', 'Grosir dan agen', 'Kantor cabang'],
    l3: ['Warung', 'Warung dan toko kelontong', 'BRI Unit'],
    status: 'menunggu',
    sumber: 'Daftar distributor dari anchor; lapisan warung hanya sebagian terdata lewat Agen BRILink',
    catatan: 'Rantai yang paling dekat dengan nasabah mikro: ujungnya warung, yang banyak di antaranya '
      + 'sudah menjadi Agen BRILink. Jangkauannya paling luas, di hampir seluruh provinsi.',
    tahunAnchor: 1948, harga: 9500000, satuan: 'ton', awalanL1: 'PT ',
    jumlahL1: 9, targetL2: 170, rentangL3: [0, 2],
    namaL1: ['Niaga Sejahtera Utama', 'Prima Distribusi Nusantara', 'Sumber Niaga Lestari',
      'Anugerah Dagang Perkasa', 'Mitra Niaga Abadi', 'Cakra Distribusi Jaya', 'Tunas Niaga Mandiri',
      'Sentral Niaga Indah', 'Pelita Distribusi Makmur'],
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
    provinsi: ['Sumatera Utara', 'Riau', 'Sumatera Selatan', 'Kalimantan Barat', 'Kalimantan Tengah',
      'Kalimantan Selatan', 'Kalimantan Timur', 'Sulawesi Tengah', 'Sulawesi Selatan'],
    l1: ['Koperasi', 'Koperasi dan agen pengumpul', KANTOR_RO],
    l2: ['Pengepul', 'Pengepul tandan buah segar (TBS)', 'Kantor cabang'],
    l3: ['Petani', 'Petani plasma dan swadaya', 'BRI Unit'],
    status: 'menunggu',
    sumber: 'Data kemitraan plasma dan pemasok TBS hanya dipegang anchor',
    catatan: 'Satu-satunya rantai yang seluruhnya di luar Jawa: Sumatera, Kalimantan, dan Sulawesi. '
      + 'Di peta, rantai ini berhenti di tingkat kabupaten.',
    tahunAnchor: 1988, harga: 2800000, satuan: 'ton TBS', awalanL1: '',
    jumlahL1: 7, targetL2: 90, rentangL3: [1, 2],
    namaL1: ['Koperasi Sawit Lestari', 'KUD Tunas Harapan', 'Koperasi Plasma Maju Bersama', 'KUD Sumber Sawit',
      'Koperasi Tani Makmur Sejahtera', 'KUD Karya Mandiri', 'Koperasi Produsen Sawit Rakyat'],
    namaL2: ['Pengepul TBS Mandiri', 'Ramp TBS Sumber Jaya', 'Pengepul Buah Sawit Makmur',
      'Ramp Sawit Berkah', 'Pengepul Tandan Harapan'],
    namaL3: ['Petani Plasma Blok', 'Kelompok Tani Sawit Rakyat', 'Petani Swadaya Kebun', 'Kelompok Tani Tunas Sawit'],
    volL1: [300, 3000], volL2: [40, 400], volL3: [2, 18],
    frekL1: [4, 20], frekL2: [4, 16], frekL3: [2, 6],
  },
  {
    id: 'R-FARMASI', nama: 'Bio Farma', anchor: 'PT Bio Farma (ilustrasi)', sektor: 'Farmasi',
    lokasiAnchor: ['3273', 'Kota Bandung', 'Unit Pasteur', -6.897, 107.598, 'KC Bandung', 'Jawa Barat'],
    provinsi: ['DKI Jakarta', 'Jawa Barat', 'Jawa Tengah', 'Jawa Timur', 'Sumatera Utara', 'Sumatera Selatan',
      'Sumatera Barat', 'Aceh', 'Lampung', 'Bali', 'Nusa Tenggara Barat', 'Kalimantan Barat',
      'Kalimantan Timur', 'Sulawesi Selatan', 'Sulawesi Utara', 'Maluku', 'Papua'],
    l1: ['PBF', 'Pedagang Besar Farmasi', KANTOR_RO],
    l2: ['Apotek', 'Apotek dan toko obat berizin', 'Kantor cabang'],
    l3: ['Klinik', 'Klinik dan praktik mandiri', 'BRI Unit'],
    status: 'sebagian',
    sumber: 'Izin PBF dan apotek terdaftar di Kemenkes; hubungan dagangnya dengan anchor dari anchor',
    catatan: 'Daftar apoteknya sebagian terbuka karena apotek wajib berizin. Yang tidak terbuka adalah '
      + 'apotek mana yang membeli dari distributor mana.',
    tahunAnchor: 1890, harga: 1850000, satuan: 'koli', awalanL1: 'PT ',
    jumlahL1: 6, targetL2: 100, rentangL3: [0, 1],
    namaL1: ['Sehat Nusantara', 'Medika Farma Utama', 'Sarana Husada Distribusi', 'Prima Medika Niaga',
      'Karya Farma Abadi', 'Nusa Medika Distribusi'],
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
  const daerah = wilayahDi(c.provinsi);
  const L1 = [], L2 = [], L3 = [];

  /* L0 · anchor, di kantor pusatnya sendiri */
  baruPelaku({
    id: `${c.id}-A0`, rantai: c.id, lapisan: 'L0', nama: c.anchor, w: c.lokasiAnchor, induk: null,
    status: 'simpanan', umurData: bulat(2, 10), dasar: 'kontrak_kerja_sama', tahun: c.tahunAnchor,
    frekuensi: null, volume: null, harga: c.harga, kantor: 'Corporate Banking', dikunjungi: true,
  });

  /* L1 · disebar bergiliran ke seluruh wilayah edar anchor */
  for (let i = 0; i < c.jumlahL1; i++) {
    const id = `${c.id}-L1-${String(i + 1).padStart(2, '0')}`;
    const w = daerah[(i * 7 + urut) % daerah.length];
    const nama = `${c.awalanL1}${c.namaL1[i % c.namaL1.length]}`;
    const k = r() < .45;
    baruPelaku({
      id, rantai: c.id, lapisan: 'L1', nama, w, induk: `${c.id}-A0`,
      status: r() < .7 ? 'simpanan' : 'belum', umurData: bulat(3, 70), dasar: 'kontrak_kerja_sama',
      tahun: bulat(1994, 2019), frekuensi: antara(...c.frekL1), volume: antara(...c.volL1),
      harga: c.harga, kantor: c.l1[2], dikunjungi: k,
    });
    L1.push({ id, w, nama, k });
  }

  /* L2 · sebagian besar di daerah induknya, sisanya di daerah edar lain */
  const jatah = L1.map(() => bulat(4, 11));
  let selisih = c.targetL2 - jatah.reduce((a, b) => a + b, 0);
  for (let i = 0; selisih !== 0; i = (i + 1) % jatah.length) {
    const arah = selisih > 0 ? 1 : -1;
    if (jatah[i] + arah >= 2) { jatah[i] += arah; selisih -= arah; }
  }
  let n2 = 0;
  for (const [iInduk, p] of L1.entries()) {
    for (let i = 0; i < jatah[iInduk]; i++) {
      const w = r() < .7 ? p.w : pilih(daerah);
      const id = `${c.id}-L2-${String(++n2).padStart(3, '0')}`;
      const k = r() < .3;
      baruPelaku({
        id, rantai: c.id, lapisan: 'L2', nama: `${pilih(c.namaL2)} ${n2}`, w, induk: p.id,
        status: r() < .4 ? 'simpanan' : r() < .12 ? 'pinjaman' : 'belum',
        umurData: bulat(5, 110), dasar: 'persetujuan_pemilik_usaha',
        tahun: bulat(2004, 2024), frekuensi: antara(...c.frekL2), volume: antara(...c.volL2),
        harga: c.harga, kantor: w[5], dikunjungi: k,
      });
      L2.push({ id, w, k });
    }
  }

  /* L3 · selalu di daerah induknya */
  let n3 = 0;
  for (const p of L2) {
    for (let i = 0, jml = bulat(...c.rentangL3); i < jml; i++) {
      const id = `${c.id}-L3-${String(++n3).padStart(3, '0')}`;
      const k = r() < .18;
      baruPelaku({
        id, rantai: c.id, lapisan: 'L3', nama: `${pilih(c.namaL3)} ${n3}`, w: p.w, induk: p.id,
        status: r() < .3 ? 'simpanan' : r() < .1 ? 'pinjaman' : 'belum',
        umurData: bulat(5, 130), dasar: 'persetujuan_pemilik_usaha',
        tahun: bulat(2008, 2025), frekuensi: antara(...c.frekL3), volume: antara(...c.volL3),
        harga: c.harga, kantor: p.w[2], dikunjungi: k,
      });
      L3.push({ id, w: p.w, k });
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

const kandidat = semuaPelaku.filter(p => p.lapisan === 'L2' || p.lapisan === 'L3');
let nr = 0;
for (const p of kandidat) {
  if (r() < .55) continue;
  const id = `R-${String(++nr).padStart(4, '0')}`;
  const umur = bulat(1, 70);
  const mantri = p.w[2] === 'Unit Cilamaya' ? MANTRI_UTAMA : pilih(PETUGAS_LAIN);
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
/* Pelaku yang sudah didatangi hampir selalu sudah dicocokkan, dan kebanyakan memang cocok:
   klaim palsu adalah pengecualian, bukan kebiasaan. Yang belum didatangi hanya sebagian
   yang sudah punya hasil pencocokan, dengan sebaran skor yang lebih lebar. */
let nv = 0;
for (const p of semuaPelaku) {
  if (r() > (p.k ? .95 : .55)) continue;
  const skor = p.k ? (r() < .78 ? bulat(90, 99) : bulat(55, 89)) : bulat(45, 99);
  const h = skor >= 90 ? 'cocok' : skor >= 70 ? 'perlu_ditinjau' : 'tidak_cocok';
  const diputus = h === 'perlu_ditinjau' && r() < .5 ? null : 'sistem (seed)';
  const sebutan = p.lapisan === 'L1' ? `${p.cfg.l1[0]} resmi`
    : p.lapisan === 'L2' ? `${p.cfg.l2[0]} resmi di bawah ${p.cfg.l1[0]}`
    : `pelanggan tetap ${p.cfg.l2[0].toLowerCase()} dalam`;
  ins('validasi', KOLOM_VALIDASI, [`V-${String(++nv).padStart(4, '0')}`, p.id,
    `Mengaku ${sebutan} jaringan ${p.cfg.anchor}`,
    skor, h, r() < .5 ? 'foto papan nama' : null, r() < .3 ? 'izin_terdaftar' : null,
    hariLalu(bulat(0, 60)) + 'T09:00:00', diputus,
    h === 'tidak_cocok' && diputus ? pilih(ALASAN) : null]);
}

/* ---------- sinyal risiko: hanya sumber publik yang boleh terisi ---------- */
const KOLOM_SINYAL = ['id_pelaku', 'jenis', 'nilai', 'aktif_sejak', 'sumber', 'keterangan'];
for (const p of semuaPelaku) {
  if (p.lapisan === 'L2' && r() < .12) ins('sinyal_risiko', KOLOM_SINYAL, [p.id, 'catatan_lapangan', null, hariLalu(bulat(0, 40)), 'publik', 'catatan mantri: penjualan turun']);
  if (p.lapisan === 'L1' && r() < .2) ins('sinyal_risiko', KOLOM_SINYAL, [p.id, 'stok_lambat', null, hariLalu(bulat(0, 50)), 'publik', 'perputaran stok melambat']);
}
ins('sinyal_risiko', KOLOM_SINYAL, [null, 'tekanan_sektor', 24, hariLalu(5), 'publik',
  'Pertumbuhan penjualan eceran melambat: 0,6% yoy pada September, dari 1,3% pada Agustus']);
ins('sinyal_risiko', KOLOM_SINYAL, [null, 'tekanan_sektor', 31, hariLalu(11), 'publik',
  'PDB pertanian hanya tumbuh 0,46% yoy pada triwulan III, jauh di bawah ekonomi nasional 5,47%']);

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

/* ---------- pengguna contoh ---------- */
const KOLOM_USER = ['id_pengguna', 'nama', 'jabatan', 'peran', 'pin', 'lingkup_wilayah', 'lingkup_unit', 'lingkup_principal', 'lingkup_rantai'];
/* Nama pengguna sengaja jelas-jelas fiktif. lingkup_rantai kosong berarti semua rantai. */
const wilayahRo = [...new Set(W.map(w => w[1]))].slice(0, 5).join('|');
ins('pengguna', KOLOM_USER, ['u-principal', 'Pengguna Anchor (contoh)', 'Perwakilan anchor', 'PRINCIPAL', '417203', null, null, 'R-PUPUK-A0', 'R-PUPUK']);
ins('pengguna', KOLOM_USER, ['u-rmcb', 'Pengguna RM CB (contoh)', 'RM Corporate Banking', 'RM_CB', '528614', null, null, null, null]);
ins('pengguna', KOLOM_USER, ['u-ro', 'Pengguna RO (contoh)', 'RO pilot', 'RO', '630925', wilayahRo, null, null, null]);
ins('pengguna', KOLOM_USER, ['u-kaunit', 'Pengguna Kepala Unit (contoh)', 'Kepala Unit Cilamaya', 'KEPALA_UNIT', '741836', null, 'Unit Cilamaya', null, null]);
ins('pengguna', KOLOM_USER, ['u-mantri', 'Pengguna Mantri (contoh)', 'Mantri Unit Cilamaya', 'MANTRI', '852947', null, 'Unit Cilamaya', null, null]);
ins('pengguna', KOLOM_USER, ['u-risk', 'Pengguna Risk (contoh)', 'Pengelola risiko', 'RISK', '963158', null, null, null, null]);
ins('pengguna', KOLOM_USER, ['u-admin', 'Admin Dashboard (contoh)', 'Pengelola dashboard', 'ADMIN', '174269', null, null, null, null]);

/* ---------- ambang & bobot: USULAN TIM, BELUM DIKALIBRASI ---------- */
const PENGATURAN = [
  ['bobot_lama_usaha', '0.2', 'Bobot lama usaha pada skor prioritas', 'prioritas', 'bobot'],
  ['bobot_frekuensi', '0.3', 'Bobot frekuensi pembelian pada skor prioritas', 'prioritas', 'bobot'],
  ['bobot_volume', '0.5', 'Bobot volume pembelian pada skor prioritas', 'prioritas', 'bobot'],
  ['acuan_lama_usaha', '15', 'Lama usaha yang dianggap nilai penuh', 'prioritas', 'tahun'],
  ['prioritas_hijau', '70', 'Skor prioritas: prospek utama di atas', 'prioritas', 'skor 0–100'],
  ['prioritas_kuning', '40', 'Skor prioritas: layak ditinjau di atas', 'prioritas', 'skor 0–100'],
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
  ['konsentrasi_hijau', '25', 'Konsentrasi eksposur distributor hijau di bawah', 'risiko', '%'],
  ['konsentrasi_kuning', '40', 'Konsentrasi eksposur distributor kuning di bawah', 'risiko', '%'],
  ['berantai_hijau', '30', 'Indeks berantai hijau di bawah', 'risiko', '0–100'],
  ['berantai_kuning', '60', 'Indeks berantai kuning di bawah', 'risiko', '0–100'],
  ['bobot_tunggakan_l3', '0.4', 'Bobot tunggakan lapisan hilir pada indeks berantai', 'risiko', 'bobot'],
  ['bobot_tunggakan_l2', '0.3', 'Bobot tunggakan lapisan tengah pada indeks berantai', 'risiko', 'bobot'],
  ['bobot_transaksi_l1', '0.2', 'Bobot penurunan transaksi distributor', 'risiko', 'bobot'],
  ['bobot_tekanan_sektor', '0.1', 'Bobot tekanan sektor', 'risiko', 'bobot'],
];
for (const p of PENGATURAN) baris.push(
  `INSERT OR IGNORE INTO pengaturan (kunci,nilai,label,kelompok,satuan) VALUES (${p.map(v).join(',')});`);

baris.splice(posisiRantai, 0, ...barisRantai);
writeFileSync(join(AKAR, 'seed.sql'), baris.join('\n') + '\n', 'utf8');
console.log(`seed.sql dibuat: ${baris.length} pernyataan · ${RANTAI.length} rantai · ${nr} riwayat rujukan · ${nv} validasi`);
for (const h of hasil)
  console.log(`  ${h.c.nama.padEnd(20)} ${String(h.terpetakan).padStart(4)} pelaku · ${h.L1.length} ${h.c.l1[0]}, ${h.L2.length} ${h.c.l2[0]}, ${h.L3.length} ${h.c.l3[0]} · ${h.provinsi} provinsi · ${h.c.status}`);
