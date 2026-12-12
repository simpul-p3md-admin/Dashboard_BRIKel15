/* Seluruh fungsi API. Kontrak: POST /api {fn, args, token} -> {ok:true,hasil} | {ok:false,error}
   Hak akses dipasang di lapisan kueri (brief 8.3 butir 4 & 5), bukan di tampilan.
   Basis data dipakai lewat adapter `q` (node:sqlite di lokal, D1 di Cloudflare).

   Rantai mengikuti keterangan RO Jakarta 12 Nov 2026:
     anchor (Pupuk Kujang) -> PUD -> PPTS -> petani/kelompok tani
   Kode L0–L3 tetap dipakai di basis data sebagai kode urut; yang dibaca pengguna PUD/PPTS. */

/* ---------- matriks hak akses (brief 8.2) — usulan tim, belum ditinjau kepatuhan ---------- */
export const AKSES = {
  PRINCIPAL:   { A: 'penuh', B: 'agregat', C: 'penuh',   D: 'tidak',   E: 'tidak' },
  RM_CB:       { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'agregat', E: 'penuh' },
  RO:          { A: 'penuh', B: 'penuh',   C: 'agregat', D: 'agregat', E: 'penuh' },
  /* Kepala Unit dan Mantri boleh mencatat cocok / tidak cocok untuk calon nasabah di unitnya
     sendiri (keputusan Rafi, 16 Nov 2026, dari audit tampilan): merekalah yang datang ke lapangan,
     dan deck serta naskah memang menyebut mereka yang mengisinya. Batas unit tetap di server. */
  KEPALA_UNIT: { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'tidak',   E: 'agregat' },
  MANTRI:      { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'tidak',   E: 'agregat' },
  /* Peran cabang (mentoring 17 Nov 2026): Pimpinan Cabang membagi tugas dan memutus kios/toko di
     cabangnya; RM cabang mengerjakan kios/toko seperti Mantri mengerjakan usaha paling bawah. */
  CABANG:      { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'tidak',   E: 'penuh' },
  RM_CABANG:   { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'tidak',   E: 'agregat' },
  RISK:        { A: 'agregat', B: 'agregat', C: 'penuh', D: 'penuh',   E: 'penuh' },
  ADMIN:       { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'penuh',   E: 'penuh' },
};
const DAFTAR_SINYAL_UNIT = ['KEPALA_UNIT', 'MANTRI', 'RM_CABANG', 'CABANG'];
/* Halaman direksi: peran yang memandang lebih dari satu kantor. Pelaksana lapangan dan
   perwakilan anchor tidak, karena lingkupnya memang satu unit atau satu jaringan. */
const PERAN_DIREKSI = ['RM_CB', 'RO', 'RISK', 'ADMIN'];
const PELAKSANA = ['MANTRI', 'KEPALA_UNIT', 'RM_CABANG', 'CABANG'];
/* Peran yang boleh melihat foto bukti kunjungan (keputusan Rafi, 16 Nov 2026). */
const PERAN_LIHAT_FOTO = ['MANTRI', 'KEPALA_UNIT', 'RM_CABANG', 'CABANG', 'RO', 'RM_CB', 'ADMIN'];
const MAKS_FOTO = 700000;   // panjang teks base64, sekitar 500 KB berkas
const SESI_JAM = 12;
/* Batas wajar tiap pengaturan (audit putaran 2: dulu tenggat −5 hari pun diterima). */
const BATAS_PENGATURAN = {
  tenggat_kunjungan: [1, 60], batas_mangkrak: [1, 365], acuan_lama_usaha: [1, 50],
  prioritas_hijau: [0, 100], prioritas_kuning: [0, 100], ambang_cocok: [0, 100], ambang_tinjau: [0, 100],
  tampilkan_pin_masuk: [0, 1], ambang_klaim: [1, 20], masa_berlaku_akun: [7, 365],
};
const BATAS_BAWAAN = { bobot_: [0, 1], cakupan_: [0, 100], porsi_: [0, 100], konsentrasi_: [0, 100], sinyal_: [0, 100],
  berantai_: [0, 100], kesegaran_: [1, 365] };
/* Nama peran yang dibaca pengguna. Kode peran (RM_CB, KEPALA_UNIT) hanya untuk mesin. */
export const NAMA_PERAN = {
  PRINCIPAL: 'Perwakilan anchor', RM_CB: 'RM Corporate Banking', RO: 'Kantor wilayah (RO)',
  KEPALA_UNIT: 'Kepala Unit', MANTRI: 'Mantri', RISK: 'Pengelola risiko', ADMIN: 'Admin',
  CABANG: 'Pimpinan Cabang', RM_CABANG: 'RM Cabang',
};
const angkaID = (n) => (n === null || n === undefined ? '—' : String(n).replace('.', ','));
const rupiahSingkat = (n) => !n ? 'Rp0' : n >= 1e12 ? `Rp${angkaID(Math.round(n / 1e11) / 10)} T` : n >= 1e9 ? `Rp${angkaID(Math.round(n / 1e8) / 10)} M`
  : n >= 1e6 ? `Rp${angkaID(Math.round(n / 1e6))} jt` : `Rp${angkaID(Math.round(n))}`;

/* ---------- istilah rantai (K-021, diperluas K-022) ----------
   Nama lapisan tidak lagi dipaku ke pupuk: tiap rantai menyimpan sebutannya sendiri,
   karena kios pupuk, toko bangunan, grosir, pengepul, dan apotek bukan hal yang sama. */
export const LAPISAN = ['L0', 'L1', 'L2', 'L3'];
export function infoLapisan(c) {
  /* Sebutan pendek tidak diulang bila nama lengkapnya sudah diawali kata yang sama
     ("Distributor resmi pupuk", bukan "Distributor · Distributor resmi pupuk"). */
  const gabung = (kode, nama) => nama.toLowerCase().startsWith(kode.toLowerCase()) ? nama : `${kode} · ${nama}`;
  return {
    L0: { kode: 'Anchor', nama: `Perusahaan induk · ${c.anchor}`, ket: 'sudah dikenal Corporate Banking',
          segmen: 'Corporate', kantor: 'Corporate Banking' },
    L1: { kode: c.kode_l1, nama: gabung(c.kode_l1, c.nama_l1), ket: 'distributor resmi perusahaan induk',
          segmen: 'Komersial / menengah', kantor: c.kantor_l1 },
    L2: { kode: c.kode_l2, nama: gabung(c.kode_l2, c.nama_l2), ket: 'pengecer di tengah rantai',
          segmen: 'Kecil', kantor: c.kantor_l2 },
    L3: { kode: c.kode_l3, nama: c.nama_l3, ket: 'usaha paling bawah, calon nasabah mikro dan BRILink',
          segmen: 'Mikro', kantor: c.kantor_l3 },
  };
}
/* Menjelaskan DARI MANA daftar usaha yang sungguhan akan diambil. Di prototype kelima rantai
   sama-sama berisi angka contoh; yang berbeda adalah seberapa mudah daftar aslinya didapat. */
const LABEL_STATUS_DATA = {
  terbuka: 'Daftar usahanya terbuka untuk umum',
  sebagian: 'Sebagian dari sumber umum, sisanya dari anchor',
  menunggu: 'Daftar usahanya harus diminta ke anchor',
};

const TAHAP = ['dirujuk', 'diterima_unit', 'dikunjungi', 'rekening_dibuka', 'debitur'];
const LABEL_TAHAP = {
  dirujuk: 'Masuk daftar', diterima_unit: 'Diterima kantor', dikunjungi: 'Dikunjungi',
  rekening_dibuka: 'Rekening dibuka', debitur: 'Debitur', keluar: 'Keluar', ditugaskan: 'Ditugaskan', diserahkan_unit: 'Diserahkan ke unit',
};
/* Catatan risiko per nasabah, hanya ditulis tim Risk (mentoring 4, 9 Des 2026). Sumbernya data nasabah
   akhir bulan (sudah bayar angsuran atau belum) dan informasi lain yang sampai ke tim Risk. */
const JENIS_RISIKO = {
  kualitas_memburuk: 'Kualitas kredit memburuk', kol_dpk: 'Masuk DPK (dalam perhatian khusus)', kol_kl: 'Masuk KL (kurang lancar)',
  indikasi_fraud: 'Indikasi fraud', percaloan: 'Indikasi percaloan', lainnya: 'Lainnya',
};
/* Kelompok telat bayar (keputusan Rafi 18 Nov 2026, pengganti kolektibilitas). */
const KELOMPOK_TELAT = [
  { kode: 'tepat', label: 'Tepat waktu', dari: 0, sampai: 0 },
  { kode: 't30', label: 'Telat 1–30 hari', dari: 1, sampai: 30 },
  { kode: 't60', label: 'Telat 31–60 hari', dari: 31, sampai: 60 },
  { kode: 't90', label: 'Telat 61–90 hari', dari: 61, sampai: 90 },
  { kode: 'tlebih', label: 'Telat lebih dari 90 hari', dari: 91, sampai: Infinity },
];
const kelompokTelat = (h) => KELOMPOK_TELAT.findIndex(k => h >= k.dari && h <= k.sampai);
/* Dua jenis penolakan dipisah (mentoring 17 Nov 2026): bukan jaringan anchor (Pencocokan) dan tidak
   layak (penilaian sesudah kunjungan). Keduanya menerima "Lainnya: ..." untuk alasan di luar daftar. */
const ALASAN_TIDAK_COCOK = [
  'bukan jaringan resmi anchor', 'usaha tidak aktif lagi', 'alamat tidak ditemukan', 'pemilik menolak didata',
];
const ALASAN_TIDAK_LAYAK = [
  'pernah telat bayar di tempat lain', 'masih ada tunggakan pinjaman', 'pinjaman di tempat lain sudah tinggi',
  'kapasitas bayar tidak cukup', 'usaha belum cukup lama', 'dokumen usaha tidak lengkap',
  'skala usaha tidak sesuai segmen', 'pemilik tidak berminat',
];
/* Alasan calon nasabah tidak bisa dikunjungi lagi (masukan Mantri, 12 Des 2026). Pindah alamat di dalam
   wilayah bukan alasan tutup: alamatnya cukup diubah. */
const ALASAN_TUTUP = [
  'pindah ke luar wilayah unit', 'pemilik meninggal dunia', 'usaha sudah tutup', 'menolak dikunjungi',
  'data ganda dengan usaha lain', 'alamat tidak ditemukan',
];
function alasanSah(alasan, daftar) {
  const a = String(alasan ?? '').trim();
  if (daftar.includes(a)) return a;
  const m = a.match(/^Lainnya:\s*(.+)$/i);
  if (m && m[1].trim().length >= 10) return 'Lainnya: ' + m[1].trim().slice(0, 200);
  if (m) throw new Error('Tuliskan alasan lainnya minimal satu kalimat pendek');
  throw new Error('Pilih salah satu alasan yang tersedia');
}

const hariIni = () => new Date().toISOString().slice(0, 10);
const selisihHari = (a, b = hariIni()) => Math.round((new Date(b) - new Date(a)) / 864e5);
const geserTanggal = (t, n) => new Date(new Date(String(t).slice(0, 10)).getTime() + n * 864e5).toISOString().slice(0, 10);
const pst = (atas, bawah) => (bawah ? Math.round((atas / bawah) * 1000) / 10 : null);
const acakToken = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());

function lampu(nilai, hijau, kuning, arah = 'naik') {
  if (nilai === null || nilai === undefined || Number.isNaN(nilai)) return 'tunggu';
  if (arah === 'naik') return nilai >= hijau ? 'hijau' : nilai >= kuning ? 'kuning' : 'merah';
  return nilai <= hijau ? 'hijau' : nilai <= kuning ? 'kuning' : 'merah';
}

export function buatApi(q) {
  const semuaPengaturan = () => q.all('SELECT * FROM pengaturan ORDER BY kelompok, kunci');
  const atur = async () => Object.fromEntries((await semuaPengaturan()).map(p => [p.kunci, parseFloat(p.nilai)]));

  /* ---------- sesi ---------- */
  const tanggalWIB = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  const tambahHari = (n) => new Date(Date.now() + 7 * 36e5 + n * 864e5).toISOString().slice(0, 10);
  function akunTertutup(p) {
    if (!p.aktif) return 'Akun ini sudah dinonaktifkan. Hubungi atasan Anda.';
    if (p.berlaku_sampai && p.berlaku_sampai < tanggalWIB()) return 'Masa berlaku akun ini sudah habis. Minta atasan Anda memperpanjangnya.';
    return null;
  }
  async function pengguna(token) {
    if (!token) throw new Error('Belum masuk');
    const u = await q.get(`SELECT p.*, s.rantai_aktif, s.token FROM sesi s
      JOIN pengguna p ON p.id_pengguna=s.id_pengguna WHERE s.token=?`, token);
    if (!u) throw new Error('Sesi berakhir, silakan masuk lagi');
    /* Sesi habis setelah 12 jam (audit putaran 2): token yang tertinggal di HP pinjaman
       tidak berlaku selamanya. */
    const dibuat = await q.get('SELECT dibuat FROM sesi WHERE token=?', token);
    if (dibuat && Date.now() - new Date(dibuat.dibuat).getTime() > SESI_JAM * 36e5) {
      await q.run('DELETE FROM sesi WHERE token=?', token);
      throw new Error('Sesi berakhir, silakan masuk lagi');
    }
    /* Akun yang dinonaktifkan atau habis masa berlakunya langsung tidak bisa dipakai, termasuk
       sesi yang masih terbuka di HP (mentoring 17 Nov 2026). */
    const alasan = akunTertutup(u);
    if (alasan) { await q.run('DELETE FROM sesi WHERE id_pengguna=?', u.id_pengguna); throw new Error(alasan); }
    return u;
  }

  /* ---------- rantai yang boleh dilihat, dan rantai yang sedang dibuka ---------- */
  const rantaiDiizinkan = (u) => (u.lingkup_rantai || '').split('|').filter(Boolean);

  async function daftarRantaiPeran(u) {
    const izin = rantaiDiizinkan(u);
    return izin.length
      ? q.all(`SELECT * FROM rantai WHERE id_rantai IN (${izin.map(() => '?').join(',')}) ORDER BY urutan`, ...izin)
      : q.all('SELECT * FROM rantai ORDER BY urutan');
  }

  /* Rantai aktif tersimpan di sesi, bukan dikirim tiap permintaan, supaya setiap layar
     pasti memakai rantai yang sama dengan yang tertulis di kepala halaman. */
  async function rantaiAktif(u) {
    const izin = rantaiDiizinkan(u);
    if (u.rantai_aktif) {
      if (izin.length && !izin.includes(u.rantai_aktif)) throw new Error('Rantai ini tidak termasuk yang bisa Anda lihat');
      const c = await q.get('SELECT * FROM rantai WHERE id_rantai=?', u.rantai_aktif);
      if (c) return c;
    }
    const semua = await daftarRantaiPeran(u);
    if (!semua.length) throw new Error('Belum ada rantai yang bisa Anda buka');
    return semua[0];
  }

  /* Konteks satu layar: rantai yang dibuka, sebutan lapisannya, dan batas barisnya. */
  async function konteks(u) {
    const rantai = await rantaiAktif(u);
    return { rantai, IL: infoLapisan(rantai), L: lingkup(u, rantai.id_rantai) };
  }
  const bisa = (u, modul) => AKSES[u.peran]?.[modul] || 'tidak';
  function wajib(u, modul, tingkat = 'agregat') {
    const p = bisa(u, modul);
    /* Pesan ini sampai ke layar, jadi ditulis dengan nama peran dan kata sehari-hari
       (audit putaran 2: dulu "Peran RISK hanya berhak melihat agregat modul A"). */
    const nama = NAMA_PERAN[u.peran] || u.peran;
    if (p === 'tidak') throw new Error(`${nama} tidak berhak membuka bagian ini`);
    if (tingkat === 'penuh' && p !== 'penuh') throw new Error(`${nama} hanya berhak melihat jumlahnya, tanpa nama usaha`);
    return p;
  }

  /* ---------- pembatasan baris: subkueri, bukan daftar id ----------
     Dua batas dipasang berlapis: lingkup peran (wilayah, unit, jaringan sendiri) dan
     rantai yang sedang dibuka. Keduanya di dalam SQL, bukan disaring setelah data keluar. */
  function lingkup(u, idRantai) {
    const dasar = lingkupPeran(u);
    if (!idRantai) return dasar;
    return {
      sql: `SELECT id_pelaku FROM pelaku WHERE id_pelaku IN (${dasar.sql}) AND id_rantai = ?`,
      params: [...dasar.params, idRantai],
    };
  }

  function lingkupPeran(u) {
    switch (u.peran) {
      /* Tim Risk bekerja per cabang (mentoring 4, 9 Des 2026). Akun Risk tanpa cabang melihat semua. */
      case 'RISK':
        if (u.lingkup_cabang) return {
          sql: `SELECT id_pelaku FROM pelaku WHERE lapisan <> 'L0' AND (kantor_penanganan = ?
                OR unit_bri_terdekat IN (SELECT nama_unit FROM unit_bri WHERE kantor_cabang = ?))`,
          params: [u.lingkup_cabang, u.lingkup_cabang],
        };
        return { sql: 'SELECT id_pelaku FROM pelaku', params: [] };
      case 'RM_CB': case 'ADMIN':
        return { sql: 'SELECT id_pelaku FROM pelaku', params: [] };
      case 'PRINCIPAL':
        return {
          sql: `SELECT p.id_pelaku FROM pelaku p
                LEFT JOIN pelaku a ON p.induk_pelaku = a.id_pelaku
                LEFT JOIN pelaku b ON a.induk_pelaku = b.id_pelaku
                WHERE p.id_pelaku = ? OR p.induk_pelaku = ? OR a.induk_pelaku = ? OR b.induk_pelaku = ?`,
          params: Array(4).fill(u.lingkup_principal),
        };
      case 'RO': {
        const w = (u.lingkup_wilayah || '').split('|').filter(Boolean);
        if (!w.length) return { sql: 'SELECT id_pelaku FROM pelaku WHERE 1=0', params: [] };
        return { sql: `SELECT id_pelaku FROM pelaku WHERE kabupaten_kota IN (${w.map(() => '?').join(',')})`, params: w };
      }
      /* Ditambah kios yang diserahkan Pimpinan Cabang ke unit ini (mentoring 4, 9 Des 2026). */
      case 'KEPALA_UNIT':
        return { sql: `SELECT id_pelaku FROM pelaku WHERE unit_bri_terdekat = ?
                UNION SELECT id_pelaku FROM rujukan WHERE unit_penerima = ?`, params: [u.lingkup_unit, u.lingkup_unit] };
      case 'MANTRI':
        return {
          sql: `SELECT id_pelaku FROM rujukan WHERE nama_mantri_penanggung_jawab = ?
                UNION SELECT id_pelaku FROM pelaku WHERE unit_bri_terdekat = ? AND lapisan = 'L3'`,
          params: [u.nama, u.lingkup_unit],
        };
      /* Pimpinan Cabang: semua usaha di unit-unit cabangnya, ditambah kios/toko yang ditangani cabang. */
      case 'CABANG':
        return {
          sql: `SELECT id_pelaku FROM pelaku WHERE lapisan <> 'L0' AND (kantor_penanganan = ?
                OR unit_bri_terdekat IN (SELECT nama_unit FROM unit_bri WHERE kantor_cabang = ?))`,
          params: [u.lingkup_cabang, u.lingkup_cabang],
        };
      /* RM cabang: yang ditugaskan kepadanya, ditambah semua kios/toko cabangnya (seperti Mantri
         melihat semua usaha paling bawah di unitnya). */
      case 'RM_CABANG':
        return {
          sql: `SELECT id_pelaku FROM rujukan WHERE nama_mantri_penanggung_jawab = ?
                UNION SELECT id_pelaku FROM pelaku WHERE lapisan = 'L2' AND kantor_penanganan = ?`,
          params: [u.nama, u.lingkup_cabang],
        };
      default:
        return { sql: 'SELECT id_pelaku FROM pelaku WHERE 1=0', params: [] };
    }
  }

  const catatJejak = (u, layar, ids) =>
    q.run('INSERT INTO jejak_akses (waktu,pengguna,peran,layar,id_pelaku_terlihat,jumlah) VALUES (?,?,?,?,?,?)',
      new Date().toISOString(), u.nama, u.peran, layar, ids.slice(0, 40).join(','), ids.length);

  /* ---------- skor prioritas (K-016) ----------
     Menjawab permintaan RO: "nggak mungkin kita datangi semua, cari mana yang paling besar."
     Volume dan frekuensi dinormalkan terhadap pelaku tertinggi DI LAPISANNYA SENDIRI, karena
     satu PUD tidak sebanding dengan satu kios. Lama usaha dinormalkan terhadap acuan tahun.
     Bobotnya usulan tim, tersimpan di tabel pengaturan. */
  function hitungSkor(rows, a) {
    const maks = {};
    for (const p of rows) {
      const m = maks[p.lapisan] ||= { volume: 0, frekuensi: 0 };
      m.volume = Math.max(m.volume, p.volume_pembelian_ton || 0);
      m.frekuensi = Math.max(m.frekuensi, p.frekuensi_pembelian || 0);
    }
    const bobotTotal = a.bobot_lama_usaha + a.bobot_frekuensi + a.bobot_volume || 1;
    const tahunKini = new Date().getFullYear();
    return rows.map(p => {
      const m = maks[p.lapisan] || { volume: 0, frekuensi: 0 };
      const lama = p.tahun_berdiri ? Math.min(1, (tahunKini - p.tahun_berdiri) / (a.acuan_lama_usaha || 15)) : null;
      const frek = m.frekuensi ? (p.frekuensi_pembelian || 0) / m.frekuensi : null;
      const vol = m.volume ? (p.volume_pembelian_ton || 0) / m.volume : null;
      const skor = (lama === null && frek === null && vol === null) ? null
        : Math.round(100 * ((a.bobot_lama_usaha * (lama ?? 0)) + (a.bobot_frekuensi * (frek ?? 0)) + (a.bobot_volume * (vol ?? 0))) / bobotTotal);
      return {
        ...p,
        lama_usaha: p.tahun_berdiri ? tahunKini - p.tahun_berdiri : null,
        skor,
        lampu_skor: lampu(skor, a.prioritas_hijau, a.prioritas_kuning),
      };
    });
  }

  function tahapDari(r) {
    if (r.alasan_keluar) return 'keluar';
    if (r.tanggal_jadi_debitur) return 'debitur';
    if (r.tanggal_rekening_dibuka) return 'rekening_dibuka';
    if (r.tanggal_dikunjungi) return 'dikunjungi';
    if (r.tanggal_diterima_unit) return 'diterima_unit';
    return 'dirujuk';
  }

  const hasilCocok = (skor, a) => skor >= a.ambang_cocok ? 'cocok' : skor >= a.ambang_tinjau ? 'perlu_ditinjau' : 'tidak_cocok';

  async function pita(blok, L) {
    const nilai = Object.values(blok);
    const b = L ? await q.get(`SELECT MAX(tanggal_pembaruan_data) t FROM pelaku WHERE id_pelaku IN (${L.sql})`, ...L.params) : null;
    return { terisi: nilai.filter(k => k !== 'tunggu').length, total: nilai.length, pembaruan: b?.t ?? null, blok };
  }

  const indikator = () => q.all('SELECT * FROM indikator_publik ORDER BY kode');
  const ringkasPelaku = (IL) => (p) => ({
    id: p.id_pelaku, nama: p.nama_badan_usaha, lapisan: p.lapisan, kode_lapisan: IL[p.lapisan].kode,
    segmen: IL[p.lapisan].segmen, wilayah: p.kabupaten_kota, kantor: p.kantor_penanganan,
    tahun_berdiri: p.tahun_berdiri, lama_usaha: p.lama_usaha,
    frekuensi: p.frekuensi_pembelian, volume_ton: p.volume_pembelian_ton, nilai_rp: p.nilai_pembelian_rp,
    klaim_rp: p.asal_nilai === 'klaim' ? p.nilai_klaim_rp : null,
    skor: p.skor, lampu: p.lampu_skor, sudah_dikunjungi: !!p.sudah_dikunjungi,
  });

  /* ================= fungsi API ================= */
  const fn = {};

  fn.versi = async () => ({ versi: '2.0.0', nama: 'Dashboard Pengawalan Pipeline', mode: 'prototipe' });
  fn.istilah = async () => ({ alasanTidakCocok: ALASAN_TIDAK_COCOK, alasanTidakLayak: ALASAN_TIDAK_LAYAK, alasanTutup: ALASAN_TUTUP, statusData: LABEL_STATUS_DATA });
  fn.istilah.tanpaToken = true;

  /* Tebakan PIN dibatasi per alamat (audit putaran 2): 10 kali salah dalam 15 menit,
     lalu alamat itu menunggu. Dihitung per alamat, bukan global, supaya orang luar tidak
     bisa mengunci semua pengguna sekaligus. */
  fn.masuk = async (_u, pin, ip = 'tanpa-alamat') => {
    const batas = new Date(Date.now() - 15 * 6e4).toISOString();
    const salah = await q.get('SELECT COUNT(*) n FROM percobaan_masuk WHERE ip = ? AND waktu > ?', ip, batas);
    if (salah.n >= 10) throw new Error('Terlalu banyak PIN salah. Coba lagi 15 menit lagi.');
    const p = await q.get('SELECT * FROM pengguna WHERE pin = ?', String(pin || '').trim());
    if (!p) {
      await q.run('INSERT INTO percobaan_masuk (ip, waktu) VALUES (?, ?)', ip, new Date().toISOString());
      throw new Error('PIN tidak dikenali');
    }
    const tutup = akunTertutup(p);
    if (tutup) throw new Error(tutup);
    await q.run('UPDATE pengguna SET terakhir_masuk = ? WHERE id_pengguna = ?', new Date().toISOString(), p.id_pengguna);
    const token = acakToken();
    await q.run('INSERT INTO sesi (token,id_pengguna,dibuat) VALUES (?,?,?)', token, p.id_pengguna, new Date().toISOString());
    return { token, saya: await fn.saya(p) };
  };
  fn.masuk.tanpaToken = true;

  /* Daftar PIN sengaja ditampilkan di halaman masuk (keputusan Rafi, 16 Nov 2026): prototype ini
     dibagikan untuk dicoba, seluruh isinya data contoh, dan tidak tersambung ke sistem mana pun.
     Bila suatu saat dipakai dengan data sungguhan, kembalikan `fn.daftarPin.hanyaLokal = true`. */
  /* Audit putaran 2: daftar ini bisa dimatikan Admin lewat Pengaturan sebelum uji kegunaan
     ke pengguna sungguhan, tanpa perlu mengubah kode. */
  fn.daftarPin = async () => {
    const a = await atur();
    if (a.tampilkan_pin_masuk === 0) return [];
    return (await q.all('SELECT nama,jabatan,peran,pin FROM pengguna WHERE tampil_masuk = 1 AND aktif = 1 ORDER BY rowid'))
      .map(p => ({ ...p, namaPeran: NAMA_PERAN[p.peran] || p.peran }));
  };
  fn.daftarPin.tanpaToken = true;

  fn.keluar = async (u, token) => { await q.run('DELETE FROM sesi WHERE token = ?', token); return true; };

  fn.saya = async (u) => {
    const semua = await daftarRantaiPeran(u);
    const rantai = await rantaiAktif(u);
    const L = lingkup(u, rantai.id_rantai);
    const n = await q.get(`SELECT COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql})`, ...L.params);
    /* Lingkup kantor wilayah ditulis ringkas ("5 kabupaten di Jawa Barat"), bukan deret nama
       kabupaten yang terpotong di kepala halaman. Daftar lengkapnya tetap ada di profil. */
    let lingkupRingkas = null;
    if (u.peran === 'RO') {
      const w = (u.lingkup_wilayah || '').split('|').filter(Boolean);
      const pv = w.length ? await q.all(`SELECT DISTINCT provinsi FROM pelaku WHERE kabupaten_kota IN (${w.map(() => '?').join(',')})`, ...w) : [];
      lingkupRingkas = `${w.length} kabupaten di ${pv.map(x => x.provinsi).join(', ') || '—'}`;
    }
    return {
      nama: u.nama, jabatan: u.jabatan, peran: u.peran, namaPeran: NAMA_PERAN[u.peran] || u.peran,
      pelaksana: PELAKSANA.includes(u.peran),
      lingkup: u.peran === 'RO' ? lingkupRingkas
        : u.peran === 'KEPALA_UNIT' || u.peran === 'MANTRI' ? u.lingkup_unit
        : u.peran === 'CABANG' || u.peran === 'RM_CABANG' || (u.peran === 'RISK' && u.lingkup_cabang) ? u.lingkup_cabang
        : u.peran === 'PRINCIPAL' ? 'Jaringan sendiri' : 'Seluruh wilayah',
      lingkupRinci: u.peran === 'RO' ? (u.lingkup_wilayah || '').split('|').join(', ') : null,
      akses: AKSES[u.peran], jumlahPelaku: n?.n ?? 0, lapisan: infoLapisan(rantai),
      rantai: { id: rantai.id_rantai, nama: rantai.nama, anchor: rantai.anchor, sektor: rantai.sektor,
                status_data: rantai.status_data, label_status: LABEL_STATUS_DATA[rantai.status_data],
                satuan: rantai.satuan_volume || 'ton' },
      jumlahRantai: semua.length,
      bolehDireksi: PERAN_DIREKSI.includes(u.peran) && AKSES[u.peran]?.A !== 'tidak',
      bolehPeriksa: !!lingkupPemutus(u) || PERAN_VERIFIKASI.includes(u.peran),
      berlakuSampai: u.berlaku_sampai || null,
    };
  };

  /* ---------- Layar pemilih rantai ----------
     Pola pengawalan ini berlaku untuk tiap nasabah korporasi yang punya jaringan
     distribusi. Pupuk Kujang dikerjakan lebih dulu karena daftarnya terbuka. */
  fn.daftarRantai = async (u) => {
    const semua = await daftarRantaiPeran(u);
    const aktif = await rantaiAktif(u);
    const kartu = [];
    for (const c of semua) {
      const L = lingkup(u, c.id_rantai);
      /* Anchor tidak dihitung: dia sudah jadi nasabah, bukan calon. */
      const h = await q.get(`SELECT COUNT(*) n, SUM(sudah_dikunjungi) k FROM pelaku
        WHERE id_pelaku IN (${L.sql}) AND lapisan <> 'L0'`, ...L.params);
      const terpetakan = h?.n ?? 0;
      kartu.push({
        id: c.id_rantai, nama: c.nama, anchor: c.anchor, sektor: c.sektor,
        lapisan: [c.nama_l1, c.nama_l2, c.nama_l3],
        status_data: c.status_data, label_status: LABEL_STATUS_DATA[c.status_data],
        sumber: c.sumber_data, catatan: c.catatan,
        terpetakan, didaftarkan: c.pelaku_didaftarkan,
        cakupan: pst(terpetakan + 1, c.pelaku_didaftarkan),
        didatangi: h?.k ?? 0, aktif: c.id_rantai === aktif.id_rantai,
      });
    }
    return { kartu, aktif: aktif.id_rantai };
  };

  fn.pilihRantai = async (u, idRantai) => {
    const izin = rantaiDiizinkan(u);
    if (izin.length && !izin.includes(idRantai)) throw new Error('Rantai ini tidak termasuk yang bisa Anda lihat');
    const c = await q.get('SELECT * FROM rantai WHERE id_rantai=?', idRantai);
    if (!c) throw new Error('Rantai tidak dikenali');
    await q.run('UPDATE sesi SET rantai_aktif=? WHERE token=?', idRantai, u.token);
    return fn.saya({ ...u, rantai_aktif: idRantai });
  };

  /* ---------- Layar lintas rantai (pimpinan) ----------
     Satu baris per rantai, tanpa daftar nama. Pertanyaannya cuma satu:
     rantai mana yang paling tertinggal. */
  fn.lintasRantai = async (u) => {
    wajib(u, 'A');
    const a = await atur();
    const semua = await daftarRantaiPeran(u);
    const baris = [];
    for (const c of semua) {
      const L = lingkup(u, c.id_rantai);
      const rows = hitungSkor(await q.all(
        `SELECT * FROM pelaku WHERE id_pelaku IN (${L.sql}) AND lapisan <> 'L0'`, ...L.params), a);
      const belum = rows.filter(p => !p.sudah_dikunjungi).length;
      const utama = rows.filter(p => p.skor !== null && p.skor >= a.prioritas_hijau).length;
      baris.push({
        id: c.id_rantai, nama: c.nama, sektor: c.sektor, anchor: c.anchor,
        status_data: c.status_data, label_status: LABEL_STATUS_DATA[c.status_data],
        terpetakan: rows.length, didaftarkan: c.pelaku_didaftarkan,
        cakupan: pst(rows.length + 1, c.pelaku_didaftarkan),
        prospek_utama: utama, belum_didatangi: belum,
        porsi_belum: pst(belum, rows.length),
      });
    }
    const dipetakan = baris.filter(b => b.terpetakan > 0);
    const tertinggal = [...dipetakan].sort((x, y) => (y.porsi_belum ?? -1) - (x.porsi_belum ?? -1))[0];
    return {
      baris,
      insight: tertinggal
        ? `${tertinggal.nama} paling tertinggal: ${Math.round(pst(tertinggal.belum_didatangi, tertinggal.terpetakan))}% calon nasabahnya belum didatangi.`
        : 'Belum ada rantai yang terdata.',
      angka: [
        { nama: 'Rantai terdata', nilai: dipetakan.length, satuan: `dari ${baris.length} rantai` },
        { nama: 'Calon nasabah', nilai: baris.reduce((s, b) => s + b.terpetakan, 0), satuan: 'semua rantai' },
        { nama: 'Belum didatangi', nilai: baris.reduce((s, b) => s + b.belum_didatangi, 0), satuan: 'calon nasabah', nada: 'perhatian' },
      ],
    };
  };

  /* ---------- Pelaksana lapangan: Mantri dan Kepala Unit ----------
     Satu daftar untuk semua rantai di unitnya. Mantri tidak perlu tahu apa itu "rantai":
     kios pupuk, warung Wings, dan apotek Bio Farma di desa yang sama ada dalam satu daftar,
     masing-masing diberi nama perusahaan induknya. Batas unit tetap dipasang di SQL. */
  async function syaratLapangan(u) {
    const semua = await daftarRantaiPeran(u);
    const ids = semua.map(c => c.id_rantai);
    const D = lingkupPeran(u);
    return {
      semua,
      syarat: `id_pelaku IN (${D.sql}) AND id_rantai IN (${ids.map(() => '?').join(',')}) AND lapisan <> 'L0'`,
      prm: [...D.params, ...ids],
    };
  }

  /* ---------- Siapa mengerjakan, mengawasi, memutus (mentoring 17 Nov 2026) ----------
     Usaha paling bawah: Mantri, diawasi dan diputus Kepala Unit. Kios/toko: RM cabang, diawasi
     dan diputus Pimpinan Cabang. Distributor: RM kantor wilayah, diawasi dan diputus kantor
     wilayah. Pengerja diambil dari penugasan terakhir; pengawas dan pemutus dari akun yang aktif. */
  async function petaTanggungJawab() {
    const [ku, cb, units, ro] = await Promise.all([
      q.all(`SELECT nama, lingkup_unit FROM pengguna WHERE peran = 'KEPALA_UNIT' AND aktif = 1`),
      q.all(`SELECT nama, lingkup_cabang FROM pengguna WHERE peran = 'CABANG' AND aktif = 1`),
      q.all('SELECT nama_unit, kantor_cabang FROM unit_bri'),
      q.get(`SELECT nama FROM pengguna WHERE peran = 'RO' AND aktif = 1 LIMIT 1`),
    ]);
    const kuUnit = new Map(ku.map(x => [x.lingkup_unit, x.nama]));
    const cbKc = new Map(cb.map(x => [x.lingkup_cabang, x.nama]));
    const kcUnit = new Map(units.map(x => [x.nama_unit, x.kantor_cabang]));
    const cabangDari = (p) => p.lapisan === 'L1' ? 'Kantor Wilayah'
      : p.lapisan === 'L2' ? (p.kantor_penanganan || kcUnit.get(p.unit_bri_terdekat)) : kcUnit.get(p.unit_bri_terdekat) || null;
    const tj = (p, pengerja) => {
      const unit = p.unit_bri_terdekat, kc = cabangDari(p);
      const atasUnit = kuUnit.get(unit) || (unit ? `Kepala ${unit}` : null);
      const atasCabang = cbKc.get(kc) || (kc ? `Pimpinan ${kc}` : null);
      const kanwil = ro?.nama || 'Kantor Wilayah';
      if (p.lapisan === 'L3') return { pengerja: pengerja || null, pengawas: atasUnit, pemutus: atasUnit };
      if (p.lapisan === 'L2') return { pengerja: pengerja || null, pengawas: atasCabang, pemutus: atasCabang };
      if (p.lapisan === 'L1') return { pengerja: pengerja || null, pengawas: kanwil, pemutus: kanwil };
      return { pengerja: 'RM Corporate Banking', pengawas: null, pemutus: null };
    };
    return { tj, cabangDari, kcUnit };
  }
  /* Pengerja = petugas pada penugasan (rujukan) terakhir tiap usaha. */
  async function pengerjaUntuk(ids) {
    const peta = new Map();
    for (let i = 0; i < ids.length; i += 90) {
      const bagian = ids.slice(i, i + 90);
      /* tg: tanggal target dari pimpinan; ts: status penutupan (masukan Mantri, 12 Des 2026). */
      for (const x of await q.all(`SELECT r.id_pelaku, r.id_rujukan, r.nama_mantri_penanggung_jawab m, r.tanggal_diterima_unit t,
          r.tanggal_dikunjungi k, r.unit_penerima up, r.alasan_keluar x, tk.tanggal tg, pt.status ts
          FROM rujukan r LEFT JOIN target_kunjungan tk ON tk.id_rujukan = r.id_rujukan
          LEFT JOIN penutupan pt ON pt.id_pelaku = r.id_pelaku
          WHERE r.id_pelaku IN (${bagian.map(() => '?').join(',')}) ORDER BY r.rowid`, ...bagian))
        peta.set(x.id_pelaku, x);
    }
    return peta;
  }

  /* ---------- Status calon nasabah (mentoring 4, 9 Des 2026) ----------
     Mas Dio bingung membaca "60 belum didatangi, 49 belum ada petugas, 22 terlambat" karena
     ketiganya saling beririsan. Sekarang tiap calon nasabah masuk TEPAT SATU dari tiga kelompok,
     dan ketiganya selalu berjumlah sama dengan total:
       tanpa  belum ada petugas (belum ditugaskan ke nama orang)
       tugas  sudah ada petugas, belum didatangi
       sudah  sudah didatangi
     "Terlambat" adalah bagian dari kelompok tugas: dihitung sejak tanggal penugasan.
     Distributor (L1) dipegang langsung kantor wilayah, jadi selalu dianggap sudah ada petugasnya. */
  const adaPetugas = (p, r) => p.lapisan === 'L1' || !!r?.m;
  /* Siapa membagi tugas (mentoring 4): Kepala Unit usaha paling bawah di unitnya dan kios yang
     diserahkan cabang ke unitnya; Pimpinan Cabang kios dan toko. Yang membagi juga yang mengesahkan
     penutupan dan mengubah tanggal target. p harus sudah di dalam lingkup lapangan u. */
  const bolehMembagi = (u, p, r) => u.peran === 'KEPALA_UNIT'
    ? p.lapisan === 'L3' || (p.lapisan === 'L2' && r?.up === u.lingkup_unit)
    : u.peran === 'CABANG' ? p.lapisan === 'L2' : false;
  /* Jatuh tempo kunjungan (masukan Mantri, 12 Des 2026): tanggal target yang diisi pimpinan saat
     menugaskan, atau tanggal ditugaskan ke orang + tenggat_kunjungan. Terlambat = hari ini sudah lewat
     tanggal itu. Usulan tutup yang menunggu pengesahan tidak dihitung terlambat. */
  const jatuhTempo = (r, a) => !r?.t ? null : r.tg || geserTanggal(r.t, a.tenggat_kunjungan);
  function golongkan(p, r, a) {
    if (p.sudah_dikunjungi) return { g: 'sudah', lewat: false };
    if (!adaPetugas(p, r)) return { g: 'tanpa', lewat: false };
    const jt = jatuhTempo(r, a);
    return { g: 'tugas', lewat: !!(jt && !r.x && r.ts !== 'menunggu' && selisihHari(jt) > 0) };
  }
  /* Bentuk SQL yang sama untuk layar yang menghitung terlambat langsung di basis data. Dipakai di
     dalam SELECT ... FROM rujukan; satu parameter: tenggat_kunjungan. */
  const SQL_LEWAT = `tanggal_diterima_unit IS NOT NULL AND alasan_keluar IS NULL
    AND date('now') > COALESCE((SELECT tk.tanggal FROM target_kunjungan tk WHERE tk.id_rujukan = rujukan.id_rujukan),
      date(tanggal_diterima_unit, '+' || ? || ' days'))
    AND id_pelaku NOT IN (SELECT id_pelaku FROM penutupan WHERE status IN ('menunggu','disahkan'))`;
  function ringkasStatus(rows, kerja, nilai, a) {
    const kosong = () => ({ n: 0, casa: 0, pinjaman: 0, adaPotensi: 0 });
    const s = { total: rows.length, tanpa: { ...kosong(), keUnit: 0 }, tugas: { ...kosong(), lewat: 0 }, sudah: { ...kosong(), menunggu: 0 },
      casa: 0, pinjaman: 0, tenggat: a.tenggat_kunjungan };
    for (const p of rows) {
      const r = kerja.get(p.id_pelaku);
      const { g, lewat } = golongkan(p, r, a);
      const b = s[g];
      b.n++;
      b.casa += p.potensi_casa_rp || 0; b.pinjaman += p.potensi_pinjaman_rp || 0;
      if (p.potensi_casa_rp || p.potensi_pinjaman_rp) b.adaPotensi++;
      if (g === 'tugas' && lewat) b.lewat++;
      if (g === 'tanpa' && r?.up && String(r.up).startsWith('Unit ') && p.lapisan === 'L2') b.keUnit++;
      if (g === 'sudah' && nilai.get(p.id_pelaku)?.status === 'menunggu') b.menunggu++;
    }
    s.casa = s.tanpa.casa + s.tugas.casa + s.sudah.casa;
    s.pinjaman = s.tanpa.pinjaman + s.tugas.pinjaman + s.sudah.pinjaman;
    return s;
  }
  /* Calon nasabah yang dihitung di ringkasan tiap peran: yang memang ia urus, bukan semua yang ia lihat.
     Kepala Unit: usaha paling bawah di unitnya + kios yang diserahkan cabang ke unitnya.
     Pimpinan Cabang: kios dan usaha paling bawah (distributor diurus kantor wilayah).
     Mantri dan RM Cabang: tugasnya sendiri. Peran lain: semua yang ia lihat. */
  /* Calon nasabah yang penutupannya sudah disahkan keluar dari semua hitungan petugas lapangan. */
  const idDitutup = async () => new Set((await q.all(`SELECT id_pelaku FROM penutupan WHERE status = 'disahkan'`)).map(x => x.id_pelaku));
  async function barisStatus(u) {
    const tutup = await idDitutup();
    const rows = (await barisLingkup(u)).filter(p => !tutup.has(p.id_pelaku));
    if (u.peran === 'CABANG') return rows.filter(p => p.lapisan === 'L2' || p.lapisan === 'L3');
    if (u.peran === 'KEPALA_UNIT') {
      const kerja = await pengerjaUntuk(rows.map(p => p.id_pelaku));
      return rows.filter(p => (p.lapisan === 'L3' && p.unit_bri_terdekat === u.lingkup_unit)
        || (p.lapisan === 'L2' && kerja.get(p.id_pelaku)?.up === u.lingkup_unit));
    }
    if (['MANTRI', 'RM_CABANG'].includes(u.peran)) {
      const kerja = await pengerjaUntuk(rows.map(p => p.id_pelaku));
      return rows.filter(p => kerja.get(p.id_pelaku)?.m === u.nama);
    }
    return rows;
  }
  async function penilaianUntuk(ids) {
    const peta = new Map();
    for (let i = 0; i < ids.length; i += 90) {
      const bagian = ids.slice(i, i + 90);
      for (const x of await q.all(`SELECT * FROM penilaian WHERE id_pelaku IN (${bagian.map(() => '?').join(',')})`, ...bagian))
        peta.set(x.id_pelaku, x);
    }
    return peta;
  }
  const tanpaContoh = (s) => s ? String(s).replace(' (contoh)', '') : s;

  /* Lingkup yang DIPUTUS seseorang (bukan yang ia lihat): Kepala Unit memutus usaha paling bawah
     di unitnya, Pimpinan Cabang kios/toko di cabangnya, kantor wilayah distributor di wilayahnya. */
  function lingkupPemutus(u) {
    switch (u.peran) {
      case 'KEPALA_UNIT': return { sql: `SELECT id_pelaku FROM pelaku WHERE lapisan = 'L3' AND unit_bri_terdekat = ?`, params: [u.lingkup_unit] };
      case 'CABANG': return { sql: `SELECT id_pelaku FROM pelaku WHERE lapisan = 'L2' AND (kantor_penanganan = ?
          OR unit_bri_terdekat IN (SELECT nama_unit FROM unit_bri WHERE kantor_cabang = ?))`, params: [u.lingkup_cabang, u.lingkup_cabang] };
      case 'RO': {
        const w = (u.lingkup_wilayah || '').split('|').filter(Boolean);
        return { sql: `SELECT id_pelaku FROM pelaku WHERE lapisan = 'L1' AND kabupaten_kota IN (${w.map(() => '?').join(',') || "''"})`, params: w };
      }
      case 'ADMIN': return { sql: `SELECT id_pelaku FROM pelaku WHERE lapisan <> 'L0'`, params: [] };
      default: return null;
    }
  }
  /* Yang memverifikasi klaim potensi dari lapangan, menurut ukurannya (mentoring 17 Nov 2026). */
  const PERAN_VERIFIKASI = ['CABANG', 'RO', 'RM_CB', 'ADMIN'];
  function lingkupVerifikasi(u) {
    switch (u.peran) {
      case 'CABANG': return { sql: `SELECT id_pelaku FROM pelaku WHERE lapisan IN ('L2','L3') AND (kantor_penanganan = ?
          OR unit_bri_terdekat IN (SELECT nama_unit FROM unit_bri WHERE kantor_cabang = ?))`, params: [u.lingkup_cabang, u.lingkup_cabang] };
      case 'RO': {
        const w = (u.lingkup_wilayah || '').split('|').filter(Boolean);
        return { sql: `SELECT id_pelaku FROM pelaku WHERE lapisan = 'L1' AND kabupaten_kota IN (${w.map(() => '?').join(',') || "''"})`, params: w };
      }
      case 'RM_CB': return { sql: `SELECT id_pelaku FROM pelaku WHERE lapisan = 'L1'`, params: [] };
      case 'ADMIN': return { sql: `SELECT id_pelaku FROM pelaku WHERE lapisan <> 'L0'`, params: [] };
      default: return null;
    }
  }

  /* Alasan didahulukan, dalam kata, bukan angka skor. */
  function alasanDidahulukan(p, maks) {
    const s = [];
    if (maks.v && (p.volume_pembelian_ton || 0) / maks.v >= .6) s.push('belanja besar');
    if (maks.f && (p.frekuensi_pembelian || 0) / maks.f >= .6) s.push('belanja rutin');
    const teks = s.length ? s.join(' dan ') : 'belanja sedang';
    return teks.charAt(0).toUpperCase() + teks.slice(1) + (p.lama_usaha ? ` · usaha ${p.lama_usaha} tahun` : '');
  }

  fn.kunjunganSaya = async (u, opsi = {}) => {
    if (!PELAKSANA.includes(u.peran)) throw new Error('Daftar kunjungan hanya untuk petugas cabang dan unit');
    const a = await atur();
    const { semua, syarat, prm } = await syaratLapangan(u);
    /* Daftar hanya berisi yang memang diurus peran ini (mentoring 4): Mantri dan RM Cabang hanya
       tugasnya sendiri, Kepala Unit usaha paling bawah + kios yang diserahkan cabang, cabang kios
       dan usaha paling bawah. Usaha tanpa petugas tidak muncul di daftar Mantri. */
    const urus = opsi && opsi.peta ? null : new Set((await barisStatus(u)).map(p => p.id_pelaku));
    const tutup = await idDitutup();
    const mentah = (await q.all(`SELECT * FROM pelaku WHERE ${syarat}`, ...prm))
      .filter(p => (!urus || urus.has(p.id_pelaku)) && !tutup.has(p.id_pelaku));
    const rantaiById = Object.fromEntries(semua.map(c => [c.id_rantai, c]));
    const rows = [];
    for (const c of semua) rows.push(...hitungSkor(mentah.filter(p => p.id_rantai === c.id_rantai), a));
    const maks = {};
    for (const p of rows) {
      const m = maks[p.id_rantai + p.lapisan] ||= { v: 0, f: 0 };
      m.v = Math.max(m.v, p.volume_pembelian_ton || 0); m.f = Math.max(m.f, p.frekuensi_pembelian || 0);
    }
    const dalam = `SELECT id_pelaku FROM pelaku WHERE ${syarat}`;
    const kerja = await pengerjaUntuk(mentah.map(p => p.id_pelaku));
    const lewat = new Set(mentah.filter(p => golongkan(p, kerja.get(p.id_pelaku), a).lewat).map(p => p.id_pelaku));
    const waspada = new Set((await q.all(`SELECT DISTINCT id_pelaku FROM sinyal_risiko WHERE id_pelaku IN (${dalam})`, ...prm))
      .map(x => x.id_pelaku));
    const hasil = {};
    for (const v of await q.all(`SELECT id_pelaku, hasil_cocok, skor_kemiripan_nama, alasan_tidak_cocok FROM validasi
      WHERE id_pelaku IN (${dalam}) ORDER BY tanggal_validasi`, ...prm)) hasil[v.id_pelaku] = v;
    const berfoto = new Set((await q.all(`SELECT id_pelaku FROM foto_kunjungan WHERE id_pelaku IN (${dalam})`, ...prm)).map(x => x.id_pelaku));
    const petugas = Object.fromEntries(mentah.map(p => [p.id_pelaku, kerja.get(p.id_pelaku)?.m || null]));   // rujukan terakhir yang berlaku
    /* Siapa boleh membagi (mentoring 4): Kepala Unit usaha paling bawah di unitnya dan kios yang
       diserahkan cabang ke unitnya; Pimpinan Cabang kios dan toko. */
    const bolehBagi = (p) => bolehMembagi(u, p, kerja.get(p.id_pelaku));
    /* Usulan tutup yang belum diputus, atau yang baru ditolak, ditampilkan di kartunya. */
    const tutupan = new Map((await q.all(`SELECT * FROM penutupan WHERE status IN ('menunggu','ditolak')
      AND id_pelaku IN (${dalam})`, ...prm)).map(x => [x.id_pelaku, x]));
    const { tj } = await petaTanggungJawab();
    const nilai = new Map((await q.all(`SELECT * FROM penilaian WHERE id_pelaku IN (${dalam})`, ...prm)).map(x => [x.id_pelaku, x]));

    const item = rows.map(p => {
      const t = tj(p, petugas[p.id_pelaku]);
      const pn = nilai.get(p.id_pelaku);
      const c = rantaiById[p.id_rantai];
      const v = hasil[p.id_pelaku];
      const h = p.sudah_dikunjungi && v ? hasilCocok(v.skor_kemiripan_nama, a) : null;
      return {
        id: p.id_pelaku, nama: p.nama_badan_usaha, rantai: c.id_rantai, rantaiNama: c.nama,
        jenis: infoLapisan(c)[p.lapisan].kode, lapisan: p.lapisan, alamat: p.alamat,
        wilayah: p.kabupaten_kota, provinsi: p.provinsi, unit: p.unit_bri_terdekat, lat: p.lat, lng: p.lng,
        lokasi: p.lokasi || 'perkiraan', temuan: p.sumber_masuk === 'temuan_lapangan',
        skor: p.skor, alasan: alasanDidahulukan(p, maks[p.id_rantai + p.lapisan] || {}),
        sudah: !!p.sudah_dikunjungi, lewat: lewat.has(p.id_pelaku), waspada: waspada.has(p.id_pelaku),
        adaFoto: berfoto.has(p.id_pelaku),
        hasil: h, alasanTidakCocok: h === 'tidak_cocok' ? v.alasan_tidak_cocok : null,
        petugas: petugas[p.id_pelaku] || null, milikSaya: petugas[p.id_pelaku] === u.nama,
        bolehBagi: bolehBagi(p),
        /* Kios yang diserahkan cabang ke unit dan belum dibagi Kepala Unit ke Mantri. */
        keUnit: !petugas[p.id_pelaku] && p.lapisan === 'L2' && String(kerja.get(p.id_pelaku)?.up || '').startsWith('Unit ')
          ? kerja.get(p.id_pelaku).up : null,
        volume: p.volume_pembelian_ton, satuan: c.satuan_volume, frekuensi: p.frekuensi_pembelian,
        nilaiRp: p.nilai_pembelian_rp, lamaUsaha: p.lama_usaha,
        asalNilai: p.asal_nilai, nilaiKlaimRp: p.nilai_klaim_rp,
        potensiCasa: p.potensi_casa_rp ?? null, potensiPinjaman: p.potensi_pinjaman_rp ?? null,
        pengawas: tanpaContoh(t.pengawas), pemutus: tanpaContoh(t.pemutus),
        penilaian: pn ? { layak: !!pn.layak, alasan: pn.alasan, status: pn.status, catatan: pn.catatan_pemutus,
          pemutus: tanpaContoh(pn.pemutus) } : null,
        cekUlang: pn && pn.status === 'cek_ulang' ? pn.catatan_pemutus : null,
        /* Jatuh tempo (masukan Mantri): hanya untuk yang sudah ada petugasnya dan belum didatangi. */
        ...(() => {
          const r = kerja.get(p.id_pelaku);
          const jt = !p.sudah_dikunjungi && adaPetugas(p, r) ? jatuhTempo(r, a) : null;
          return { ditugaskan: jt ? r.t : null, jatuhTempo: jt, sisaHari: jt ? -selisihHari(jt) : null, targetPimpinan: jt ? !!r.tg : false };
        })(),
        penutupan: (() => {
          const t = tutupan.get(p.id_pelaku);
          return t ? { status: t.status, alasan: t.alasan, catatan: t.catatan, oleh: tanpaContoh(t.oleh), waktu: t.waktu,
            pemutus: tanpaContoh(t.pemutus), catatanPemutus: t.catatan_pemutus } : null;
        })(),
        pengesahTutup: p.lapisan === 'L3' || String(kerja.get(p.id_pelaku)?.up || '').startsWith('Unit ') ? 'Kepala Unit' : 'Pimpinan Cabang',
      };
    });
    /* Yang diminta cek ulang pemutus paling atas, lalu yang belum didatangi; di antaranya yang terlambat
       dikunjungi paling dulu, lalu menurut skor. */
    const usulTutup = (x) => x.penutupan?.status === 'menunggu';
    item.sort((x, y) => (!!y.cekUlang - !!x.cekUlang) || (x.sudah - y.sudah) || (usulTutup(x) - usulTutup(y)) || (y.lewat - x.lewat) || ((y.skor ?? -1) - (x.skor ?? -1)));
    await catatJejak(u, 'Kunjungan saya', item.map(x => x.id));

    const belum = item.filter(x => !x.sudah), sudah = item.filter(x => x.sudah), lw = item.filter(x => x.lewat);
    /* Yang sudah ditutup, untuk pimpinan yang bisa membukanya lagi. */
    let ditutup = [];
    if (['KEPALA_UNIT', 'CABANG'].includes(u.peran) && !(opsi && opsi.peta)) {
      const tt = await q.all(`SELECT pt.*, p.nama_badan_usaha nama, p.lapisan, p.unit_bri_terdekat, p.kantor_penanganan FROM penutupan pt
        JOIN pelaku p ON p.id_pelaku = pt.id_pelaku WHERE pt.status = 'disahkan' AND pt.id_pelaku IN (${dalam}) ORDER BY pt.waktu_putus DESC`, ...prm);
      const kt = await pengerjaUntuk(tt.map(t => t.id_pelaku));
      ditutup = tt.filter(t => bolehMembagi(u, t, kt.get(t.id_pelaku))).map(t => ({ id: t.id_pelaku, nama: t.nama, alasan: t.alasan,
        catatan: t.catatan, oleh: tanpaContoh(t.oleh), pemutus: tanpaContoh(t.pemutus), waktu: t.waktu_putus }));
    }
    const cek = item.filter(x => x.cekUlang).length;
    return {
      item, ditutup, alasanTutup: ALASAN_TUTUP, tenggat: a.tenggat_kunjungan, alasanTidakCocok: ALASAN_TIDAK_COCOK, alasanTidakLayak: ALASAN_TIDAK_LAYAK,
      /* Yang boleh dibagi: Kepala Unit ke Mantri unitnya; Pimpinan Cabang ke RM Cabang atau ke salah satu
         unit di cabangnya, tidak langsung ke Mantri (keputusan Rafi, 10 Des 2026). */
      petugasUnit: u.peran === 'KEPALA_UNIT' ? await petugasUnit(u.lingkup_unit)
        : u.peran === 'CABANG' ? await petugasCabang(u.lingkup_cabang) : null,
      unitCabang: u.peran === 'CABANG'
        ? (await q.all('SELECT nama_unit FROM unit_bri WHERE kantor_cabang = ? ORDER BY nama_unit', u.lingkup_cabang)).map(x => x.nama_unit) : null,
      cekUlang: cek,
      perRantai: semua.map(c => ({ id: c.id_rantai, nama: c.nama, n: item.filter(x => x.rantai === c.id_rantai).length })).filter(x => x.n),
      insight: item.length === 0 ? 'Belum ada calon nasabah di wilayah Anda.'
        : (cek ? `${cek} penilaian diminta dicek ulang oleh pemutus. ` : '')
          + (lw.length ? `${lw.length} calon nasabah sudah terlambat dikunjungi.` : `${belum.length} calon nasabah belum didatangi.`)
          + ' Mulai dari yang paling atas.',
      /* Kepala Unit dan Pimpinan Cabang membaca blok Status calon nasabah (tiga kelompok tanpa irisan),
         jadi kartu angka di sini hanya untuk petugas lapangan. */
      angka: ['KEPALA_UNIT', 'CABANG'].includes(u.peran) ? [] : [
        { nama: 'Belum didatangi', nilai: belum.length, satuan: `dari ${item.length} tugas Anda`, nada: 'perhatian' },
        { nama: 'Terlambat dikunjungi', nilai: lw.length, satuan: 'bagian dari yang belum didatangi, sudah lewat tanggal paling lambat', nada: 'bahaya' },
        { nama: 'Sudah didatangi', nilai: sudah.length, satuan: `${sudah.filter(x => x.hasil === 'cocok').length} terbukti jaringan anchor`, nada: 'baik' },
      ],
    };
  };

  /* Mencatat hasil kunjungan dari lapangan: sudah atau belum didatangi, lalu cocok atau tidak
     cocok dengan daftar anchor beserta alasannya. Berlaku untuk rantai mana pun di unitnya. */
  fn.isiHasilKunjungan = async (u, id, isian = {}) => {
    wajib(u, 'B', 'penuh');
    const { syarat, prm } = await syaratLapangan(u);
    const p = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND ${syarat}`, id, ...prm);
    if (!p) throw new Error('Calon nasabah ini di luar wilayah Anda');
    /* Tanpa petugas, kunjungan tidak boleh tercatat (mentoring 4, 9 Des 2026): setiap kunjungan harus
       jelas siapa yang ditugaskan. Petugas lapangan hanya mengisi tugasnya sendiri. */
    const r = (await pengerjaUntuk([id])).get(id);
    if (!adaPetugas(p, r)) throw new Error(p.lapisan === 'L2'
      ? 'Belum ada petugas. Pimpinan Cabang perlu menugaskannya dulu.' : 'Belum ada petugas. Kepala Unit perlu menugaskannya dulu.');
    if (['MANTRI', 'RM_CABANG'].includes(u.peran) && r?.m !== u.nama)
      throw new Error(`Usaha ini ditugaskan ke ${tanpaContoh(r?.m) || 'petugas lain'}, bukan ke Anda`);
    if (r?.ts === 'disahkan') throw new Error('Calon nasabah ini sudah ditutup dari daftar kunjungan. Minta atasan membukanya lagi bila perlu.');
    const sudah = isian.sudah === undefined ? !!p.sudah_dikunjungi : !!isian.sudah;
    /* Potensi CASA dan pinjaman (mentoring 4): boleh kosong, dalam rupiah. */
    const potensiBaru = 'potensiCasa' in isian || 'potensiPinjaman' in isian;
    const casa = 'potensiCasa' in isian ? angkaBoleh(isian.potensiCasa, 0, 1e13, 'Potensi CASA') : p.potensi_casa_rp;
    const pinjam = 'potensiPinjaman' in isian ? angkaBoleh(isian.potensiPinjaman, 0, 1e13, 'Potensi pinjaman') : p.potensi_pinjaman_rp;
    if (isian.hasil) {
      wajib(u, 'C', 'penuh');
      if (!['cocok', 'tidak_cocok'].includes(isian.hasil)) throw new Error('Hasil harus cocok atau tidak cocok');
      if (!sudah) throw new Error('Tandai sudah didatangi dulu sebelum mengisi hasilnya');
      if (isian.hasil === 'tidak_cocok' && !isian.alasan) throw new Error('Hasil tidak cocok wajib disertai alasan');
      if (isian.hasil === 'tidak_cocok') isian.alasan = alasanSah(isian.alasan, ALASAN_TIDAK_COCOK);
    }
    /* Penilaian layak atau tidak layak (mentoring 17 Nov 2026): sesudah didatangi, lalu diperiksa
       silang pemutus. Mengisi ulang mengembalikan statusnya ke "menunggu pemutus". */
    if (isian.layak !== undefined && isian.layak !== null) {
      if (!sudah) throw new Error('Tandai sudah didatangi dulu sebelum menilai layak atau tidak');
      if (!isian.layak) {
        if (!isian.alasanLayak) throw new Error('Penilaian tidak layak wajib disertai alasan');
        isian.alasanLayak = alasanSah(isian.alasanLayak, ALASAN_TIDAK_LAYAK);
      }
    }
    /* Foto bukti wajib setiap kali menandai "sudah didatangi" (keputusan Rafi, 16 Nov 2026).
       Kunjungan lama di data contoh yang sudah berstatus "sudah" tetap boleh diubah hasilnya. */
    if (isian.foto) periksaFoto(isian.foto);
    if (sudah && !p.sudah_dikunjungi && !isian.foto && !(await adaFoto(id)))
      throw new Error('Foto bukti kunjungan wajib dilampirkan');
    await q.run('UPDATE pelaku SET sudah_dikunjungi=? WHERE id_pelaku=?', sudah ? 1 : 0, id);
    if (potensiBaru && (casa !== p.potensi_casa_rp || pinjam !== p.potensi_pinjaman_rp))
      await q.run('UPDATE pelaku SET potensi_casa_rp = ?, potensi_pinjaman_rp = ?, potensi_oleh = ?, potensi_waktu = ? WHERE id_pelaku = ?',
        casa, pinjam, u.nama, new Date().toISOString(), id);
    if (sudah) await q.run('UPDATE rujukan SET tanggal_dikunjungi = COALESCE(tanggal_dikunjungi, ?) WHERE id_pelaku = ?', hariIni(), id);
    if (sudah && isian.foto) await q.run(`INSERT OR REPLACE INTO foto_kunjungan (id_pelaku, data, diambil, oleh) VALUES (?,?,?,?)`,
      id, isian.foto, new Date().toISOString(), u.nama);
    if (!sudah) await q.run('DELETE FROM foto_kunjungan WHERE id_pelaku = ?', id);
    if (!sudah) await q.run('DELETE FROM penilaian WHERE id_pelaku = ?', id);
    if (sudah && isian.layak !== undefined && isian.layak !== null)
      await q.run(`INSERT OR REPLACE INTO penilaian (id_pelaku, layak, alasan, oleh, waktu, status, pemutus, waktu_putus, catatan_pemutus, layak_awal)
        VALUES (?,?,?,?,?, 'menunggu', NULL, NULL, NULL, NULL)`, id, isian.layak ? 1 : 0, isian.layak ? null : isian.alasanLayak,
        u.nama, new Date().toISOString());
    if (isian.hasil) {
      const sekarang = new Date().toISOString();
      const skor = isian.hasil === 'cocok' ? 100 : 0;
      const alasan = isian.hasil === 'tidak_cocok' ? isian.alasan : null;
      const v = await q.get('SELECT id_validasi FROM validasi WHERE id_pelaku=? ORDER BY tanggal_validasi DESC LIMIT 1', id);
      if (v) await q.run(`UPDATE validasi SET hasil_cocok=?, skor_kemiripan_nama=?, diputuskan_oleh=?, tanggal_validasi=?,
          alasan_tidak_cocok=? WHERE id_validasi=?`, isian.hasil, skor, u.nama, sekarang, alasan, v.id_validasi);
      else await q.run(`INSERT INTO validasi (id_validasi,id_pelaku,klaim_pelaku,skor_kemiripan_nama,hasil_cocok,
          bukti_pendukung,tanggal_validasi,diputuskan_oleh,alasan_tidak_cocok) VALUES (?,?,?,?,?,?,?,?,?)`,
        'V-K-' + String(acakToken()).replace(/-/g, '').slice(0, 10), id, 'Dicek langsung saat kunjungan',
        skor, isian.hasil, 'kunjungan lapangan', sekarang, u.nama, alasan);
    }
    await catatJejak(u, 'Kunjungan · isi hasil', [id]);
    return { id, sudah, hasil: isian.hasil || null, layak: isian.layak ?? null, adaFoto: sudah && (!!isian.foto || await adaFoto(id)) };
  };

  /* Potensi CASA dan pinjaman satu usaha (mentoring 4, 9 Des 2026). Boleh diisi sebelum ditugaskan oleh
     yang mendelegasikan (Kepala Unit, Pimpinan Cabang) atau RM CB, dan oleh petugasnya sendiri. */
  fn.simpanPotensi = async (u, id, casa, pinjaman) => {
    const n1 = angkaBoleh(casa, 0, 1e13, 'Potensi CASA'), n2 = angkaBoleh(pinjaman, 0, 1e13, 'Potensi pinjaman');
    let p;
    if (PELAKSANA.includes(u.peran)) {
      const { syarat, prm } = await syaratLapangan(u);
      p = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND ${syarat}`, id, ...prm);
      if (p && ['MANTRI', 'RM_CABANG'].includes(u.peran) && (await pengerjaUntuk([id])).get(id)?.m !== u.nama)
        throw new Error('Potensi diisi petugas yang ditugaskan, atau atasannya');
    } else if (['RM_CB', 'ADMIN'].includes(u.peran)) {
      p = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND lapisan <> 'L0'`, id);
    } else throw new Error(`${NAMA_PERAN[u.peran]} tidak mengisi potensi`);
    if (!p) throw new Error('Usaha ini di luar wilayah Anda');
    await q.run('UPDATE pelaku SET potensi_casa_rp = ?, potensi_pinjaman_rp = ?, potensi_oleh = ?, potensi_waktu = ? WHERE id_pelaku = ?',
      n1, n2, u.nama, new Date().toISOString(), id);
    await catatJejak(u, 'Kunjungan · potensi', [id]);
    return { id, casa: n1, pinjaman: n2 };
  };

  /* ---------- Foto bukti kunjungan ----------
     Disimpan di D1 sebagai JPEG yang sudah dikecilkan di HP (sekitar 150 KB). Hanya peran yang
     menggarap atau mengawasi kunjungan yang boleh melihat; anchor dan pengelola risiko tidak
     (keputusan Rafi, 16 Nov 2026). Lokasi GPS tidak dicatat. */
  function periksaFoto(foto) {
    if (typeof foto !== 'string' || !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(foto))
      throw new Error('Foto harus berupa gambar JPEG');
    if (foto.length > MAKS_FOTO) throw new Error('Foto terlalu besar. Coba ambil ulang.');
  }
  async function adaFoto(id) {
    return !!(await q.get('SELECT 1 x FROM foto_kunjungan WHERE id_pelaku = ?', id));
  }
  async function setFoto(ids) {
    if (!ids.length) return new Set();
    const hasil = new Set();
    for (let i = 0; i < ids.length; i += 90) {
      const bagian = ids.slice(i, i + 90);
      for (const x of await q.all(`SELECT id_pelaku FROM foto_kunjungan WHERE id_pelaku IN (${bagian.map(() => '?').join(',')})`, ...bagian))
        hasil.add(x.id_pelaku);
    }
    return hasil;
  }
  fn.fotoKunjungan = async (u, id) => {
    if (!PERAN_LIHAT_FOTO.includes(u.peran)) throw new Error(`${NAMA_PERAN[u.peran] || u.peran} tidak bisa melihat foto kunjungan`);
    const D = PELAKSANA.includes(u.peran) ? null : lingkupPeran(u);
    const dalam = D
      ? await q.get(`SELECT 1 x FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${D.sql})`, id, ...D.params)
      : await (async () => { const { syarat, prm } = await syaratLapangan(u);
          return q.get(`SELECT 1 x FROM pelaku WHERE id_pelaku = ? AND ${syarat}`, id, ...prm); })();
    if (!dalam) throw new Error('Usaha ini di luar wilayah yang bisa Anda lihat');
    const f = await q.get('SELECT data, diambil, oleh FROM foto_kunjungan WHERE id_pelaku = ?', id);
    if (!f) throw new Error('Belum ada foto untuk kunjungan ini');
    await catatJejak(u, 'Foto kunjungan', [id]);
    return { ...f, oleh: String(f.oleh).replace(' (contoh)', '') };
  };

  /* Rekap untuk Kepala Unit: per petugas, berapa yang sudah didatangi dan siapa yang tertinggal. */
  fn.rekapUnit = async (u) => {
    if (!['KEPALA_UNIT', 'ADMIN'].includes(u.peran)) throw new Error('Rekap unit hanya untuk Kepala Unit');
    const a = await atur();
    /* Yang dihitung sama dengan blok Status calon nasabah: usaha paling bawah di unit ini dan kios yang
       diserahkan cabang ke unit ini (mentoring 4). Satu calon nasabah dihitung dari rujukan terakhirnya,
       supaya jumlah tugas + belum ditugaskan sama dengan jumlah calon nasabah di unit. */
    const pelakuUnit = await barisStatus(u);
    const ids = pelakuUnit.map(p => p.id_pelaku);
    const [kerja, berfoto] = await Promise.all([pengerjaUntuk(ids), setFoto(ids)]);
    const tenggat = a.tenggat_kunjungan;
    const per = {};
    for (const p of pelakuUnit) {
      const r = kerja.get(p.id_pelaku);
      const nama = (r?.m || '').replace(' (contoh)', '');
      const b = per[nama] ||= { petugas: nama || 'Belum ditugaskan', ditugaskan: 0, sudah: 0, belum: 0, lewat: 0, tanpaFoto: 0 };
      b.ditugaskan++;
      if (p.sudah_dikunjungi) b.sudah++; else b.belum++;
      if (p.sudah_dikunjungi && !berfoto.has(p.id_pelaku)) b.tanpaFoto++;
      if (golongkan(p, r, a).lewat) b.lewat++;
    }
    const baris = Object.entries(per).filter(([k]) => k).map(([, v]) => ({ ...v, porsi: pst(v.sudah, v.ditugaskan) }))
      .sort((x, y) => y.lewat - x.lewat || x.porsi - y.porsi);
    const tanpa = per[''] || null;
    const terberat = baris[0];
    /* Kinerja per petugas di unit ini: rasio layak, perubahan oleh pemutus, titik GPS (mentoring 17 Nov). */
    const kinerja = await hitungKinerja(pelakuUnit.filter(p => p.lapisan === 'L3'));
    return {
      baris, kinerja, belumDitugaskan: tanpa ? tanpa.ditugaskan : 0, tenggat,
      insight: !baris.length ? 'Belum ada calon nasabah yang ditugaskan di unit ini.'
        : (terberat && terberat.lewat ? `${terberat.petugas.replace(' (contoh)', '')} paling perlu dibantu.` : 'Semua petugas sesuai tenggat.'),
      /* Angka utama dibaca dari blok Status calon nasabah di atas tabel (tiga kelompok tanpa irisan). */
      angka: [],
    };
  };

  /* Petugas yang bisa diberi tugas di satu unit: akun Mantri unit itu dan petugas yang sudah
     tercatat memegang rujukan di unit itu. */
  async function petugasUnit(unit) {
    /* Akun yang dinonaktifkan tidak bisa diberi tugas lagi (mentoring 17 Nov 2026). */
    const mati = new Set((await q.all(`SELECT nama FROM pengguna WHERE aktif = 0`)).map(x => x.nama));
    const dari = await q.all(`SELECT nama FROM pengguna WHERE peran = 'MANTRI' AND lingkup_unit = ? AND aktif = 1
      UNION SELECT DISTINCT nama_mantri_penanggung_jawab FROM rujukan
      WHERE unit_penerima = ? AND nama_mantri_penanggung_jawab IS NOT NULL`, unit, unit);
    return [...new Set(dari.map(x => x.nama))].filter(n => !mati.has(n)).sort();
  }
  /* Petugas cabang untuk kios/toko: RM cabang (dan AO yang sudah memegang kios cabang ini).
     Pimpinan Cabang tidak menunjuk Mantri langsung; kios untuk Mantri diserahkan ke unitnya dulu,
     lalu Kepala Unit yang membaginya (keputusan Rafi, 10 Des 2026). */
  async function petugasCabang(kc) {
    const dari = await q.all(`SELECT nama FROM pengguna WHERE aktif = 1 AND peran = 'RM_CABANG' AND lingkup_cabang = ?
      UNION SELECT DISTINCT r.nama_mantri_penanggung_jawab FROM rujukan r
      WHERE r.unit_penerima = ? AND r.nama_mantri_penanggung_jawab IS NOT NULL
        AND r.nama_mantri_penanggung_jawab NOT IN (SELECT nama FROM pengguna WHERE peran = 'MANTRI')`, kc, kc);
    const mati = new Set((await q.all(`SELECT nama FROM pengguna WHERE aktif = 0`)).map(x => x.nama));
    return [...new Set(dari.map(x => x.nama))].filter(n => !mati.has(n)).sort();
  }

  /* Penugasan bertingkat (mentoring 17 Nov 2026, diperjelas mentoring 4 pada 9 Des 2026):
       Pimpinan Cabang  kios/toko  -> RM Cabang, atau diserahkan ke satu unit di cabangnya
       Kepala Unit      usaha paling bawah, dan kios yang diserahkan ke unitnya -> Mantri unit itu
     Disposisi selalu berakhir di nama orang. Tanggal penugasan ke orang menjadi awal hitungan
     terlambat dikunjungi. Untuk menyerahkan ke unit, petugas diisi "unit:<nama unit>". */
  fn.tugaskan = async (u, id, petugas, target) => {
    if (!['KEPALA_UNIT', 'CABANG'].includes(u.peran)) throw new Error('Tugas kunjungan dibagi oleh Kepala Unit atau Pimpinan Cabang');
    const { syarat, prm } = await syaratLapangan(u);
    const p = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND ${syarat}`, id, ...prm);
    if (!p) throw new Error('Calon nasabah ini di luar wilayah Anda');
    const r = await q.get('SELECT id_rujukan, nama_mantri_penanggung_jawab m, unit_penerima up FROM rujukan WHERE id_pelaku = ? ORDER BY rowid DESC LIMIT 1', id);
    if (u.peran === 'KEPALA_UNIT') {
      const boleh = p.lapisan === 'L3' || (p.lapisan === 'L2' && r?.up === u.lingkup_unit);
      if (!boleh) throw new Error(p.lapisan === 'L2' ? 'Kios dan toko dibagi oleh Pimpinan Cabang' : 'Distributor dipegang kantor wilayah');
    } else if (p.lapisan !== 'L2') throw new Error('Usaha paling bawah dibagi oleh Kepala Unit');

    const keUnit = u.peran === 'CABANG' && String(petugas || '').startsWith('unit:') ? String(petugas).slice(5) : null;
    if (keUnit) {
      if (!(await q.get('SELECT 1 x FROM unit_bri WHERE nama_unit = ? AND kantor_cabang = ?', keUnit, u.lingkup_cabang)))
        throw new Error('Unit itu bukan bagian dari cabang Anda');
    } else {
      const daftar = u.peran === 'KEPALA_UNIT' ? await petugasUnit(u.lingkup_unit) : await petugasCabang(u.lingkup_cabang);
      if (!daftar.includes(petugas)) throw new Error(u.peran === 'CABANG'
        ? 'Pilih RM Cabang, atau serahkan ke unit supaya Kepala Unit menunjuk Mantri' : 'Petugas tidak dikenal atau sudah tidak aktif');
    }
    const nama = keUnit ? null : petugas;
    const penerima = keUnit || (u.peran === 'KEPALA_UNIT' ? u.lingkup_unit : u.lingkup_cabang);
    /* Tanggal paling lambat dikunjungi (masukan Mantri, 12 Des 2026): boleh diisi pimpinan, paling cepat
       hari ini dan paling lama 60 hari lagi. Kosong = ikut tenggat bawaan di pengaturan. */
    const tgl = nama && target ? String(target).slice(0, 10) : null;
    if (tgl && (!/^\d{4}-\d{2}-\d{2}$/.test(tgl) || tgl < hariIni() || tgl > geserTanggal(hariIni(), 60)))
      throw new Error('Tanggal paling lambat harus antara hari ini dan 60 hari lagi');
    let idr = r?.id_rujukan;
    if (r) {
      /* Hitungan terlambat mulai saat sampai ke nama orang; diserahkan ke unit belum dihitung. Bila
         dialihkan ke orang lain, hitungan diulang dari hari ini supaya petugas baru tidak menanggung
         keterlambatan petugas sebelumnya (masukan Mantri, 12 Des 2026). */
      await q.run(`UPDATE rujukan SET nama_mantri_penanggung_jawab = ?, unit_penerima = ?,
        tanggal_diterima_unit = CASE WHEN ? IS NULL THEN NULL
          WHEN nama_mantri_penanggung_jawab IS NULL OR tanggal_diterima_unit IS NULL OR nama_mantri_penanggung_jawab <> ? THEN ?
          ELSE tanggal_diterima_unit END WHERE id_rujukan = ?`, nama, penerima, nama, nama, hariIni(), r.id_rujukan);
    } else {
      idr = 'R-T-' + String(acakToken()).replace(/-/g, '').slice(0, 10);
      await q.run(`INSERT INTO rujukan (id_rujukan,id_pelaku,unit_penerima,nama_mantri_penanggung_jawab,tanggal_dirujuk,tanggal_diterima_unit)
        VALUES (?,?,?,?,?,?)`, idr, id, penerima, nama, hariIni(), nama ? hariIni() : null);
    }
    if (tgl) await q.run(`INSERT INTO target_kunjungan (id_rujukan, tanggal, oleh, waktu) VALUES (?,?,?,?)
      ON CONFLICT(id_rujukan) DO UPDATE SET tanggal = excluded.tanggal, oleh = excluded.oleh, waktu = excluded.waktu`,
      idr, tgl, u.nama, new Date().toISOString());
    else await q.run('DELETE FROM target_kunjungan WHERE id_rujukan = ?', idr);
    /* Riwayat penugasan: siapa menugaskan, kapan, dari siapa ke siapa. */
    const catatan = (tgl ? `paling lambat ${tgl}; ` : '') + (keUnit ? `diserahkan ke ${keUnit}, menunggu Kepala Unit menunjuk Mantri`
      : r?.m && r.m !== nama ? `dialihkan dari ${tanpaContoh(r.m)} ke ${tanpaContoh(nama)}` : `ditugaskan ke ${tanpaContoh(nama)}`);
    await q.run(`INSERT INTO riwayat_tahap (id_rujukan, dari, ke, waktu, oleh, catatan) VALUES (?,?,?,?,?,?)`,
      idr, r?.m ? 'ditugaskan' : null, keUnit ? 'diserahkan_unit' : 'ditugaskan', new Date().toISOString(), u.nama, catatan);
    await catatJejak(u, 'Kunjungan · bagi tugas', [id]);
    return { id, petugas: nama, unit: keUnit, target: tgl };
  };

  /* ================= Masukan Mantri (12 Des 2026) =================
     Di lapangan nasabah pindah, meninggal, atau usahanya tutup. Petugas yang ditugaskan bisa mengubah
     alamat dan nama usaha, dan mengusulkan tutup dari daftar kunjungan beserta alasannya. Yang
     mengesahkan adalah yang membagi tugas (Kepala Unit atau Pimpinan Cabang), supaya penutupan tidak
     dipakai untuk menghapus tugas yang sulit didatangi. Pimpinan yang menutup langsung sah. */
  async function usahaLapangan(u, id) {
    if (!PELAKSANA.includes(u.peran)) throw new Error('Data usaha diubah oleh petugas cabang atau unit');
    const { syarat, prm } = await syaratLapangan(u);
    const p = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND ${syarat}`, id, ...prm);
    if (!p) throw new Error('Calon nasabah ini di luar wilayah Anda');
    const r = (await pengerjaUntuk([id])).get(id);
    const petugas = !!r?.m && r.m === u.nama;
    return { p, r, petugas, pemutus: bolehMembagi(u, p, r) };
  }
  const catatData = (id, kolom, dari, ke, u, catatan = null) => q.run(
    `INSERT INTO riwayat_data (id_pelaku, kolom, dari, ke, waktu, oleh, catatan) VALUES (?,?,?,?,?,?,?)`,
    id, kolom, dari ?? null, ke ?? null, new Date().toISOString(), u.nama, catatan);

  fn.ubahDataUsaha = async (u, id, isian = {}) => {
    const { p, petugas, pemutus } = await usahaLapangan(u, id);
    if (!petugas && !pemutus) throw new Error('Data usaha ini diubah oleh petugas yang ditugaskan atau atasannya');
    const ubah = {};
    if ('alamat' in isian) {
      const v = teks(isian.alamat, 200);
      if (v.length < 8) throw new Error('Tulis alamat lengkap: jalan, nomor, desa atau kelurahan');
      if (v !== p.alamat) ubah.alamat = v;
    }
    if ('nama' in isian) {
      const v = teks(isian.nama);
      if (v.length < 3) throw new Error('Isi nama usaha');
      if (v !== p.nama_badan_usaha) ubah.nama_badan_usaha = v;
    }
    if (!Object.keys(ubah).length) return { id, berubah: 0 };
    for (const [k, v] of Object.entries(ubah)) {
      await q.run(`UPDATE pelaku SET ${k} = ?, tanggal_pembaruan_data = ? WHERE id_pelaku = ?`, v, hariIni(), id);
      await catatData(id, k === 'alamat' ? 'alamat' : 'nama', k === 'alamat' ? p.alamat : p.nama_badan_usaha, v, u);
    }
    await catatJejak(u, 'Kunjungan · ubah data usaha', [id]);
    return { id, berubah: Object.keys(ubah).length };
  };

  fn.usulTutup = async (u, id, isian = {}) => {
    const { petugas, pemutus } = await usahaLapangan(u, id);
    if (!petugas && !pemutus) throw new Error('Penutupan diusulkan oleh petugas yang ditugaskan');
    const alasan = alasanSah(isian.alasan, ALASAN_TUTUP);
    const catatan = teks(isian.catatan, 300) || null;
    const ada = await q.get('SELECT status FROM penutupan WHERE id_pelaku = ?', id);
    if (ada?.status === 'disahkan') throw new Error('Calon nasabah ini sudah ditutup');
    const sekarang = new Date().toISOString();
    const status = pemutus ? 'disahkan' : 'menunggu';
    await q.run(`INSERT INTO penutupan (id_pelaku, alasan, catatan, oleh, waktu, status, pemutus, waktu_putus, catatan_pemutus)
      VALUES (?,?,?,?,?,?,?,?,NULL) ON CONFLICT(id_pelaku) DO UPDATE SET alasan = excluded.alasan, catatan = excluded.catatan,
        oleh = excluded.oleh, waktu = excluded.waktu, status = excluded.status, pemutus = excluded.pemutus,
        waktu_putus = excluded.waktu_putus, catatan_pemutus = NULL`,
      id, alasan, catatan, u.nama, sekarang, status, pemutus ? u.nama : null, pemutus ? sekarang : null);
    await catatData(id, 'penutupan', ada?.status || null, status, u, alasan + (catatan ? ' · ' + catatan : ''));
    await catatJejak(u, 'Kunjungan · usul tutup', [id]);
    return { id, status };
  };

  fn.putusTutup = async (u, id, setuju, catatan) => {
    const { pemutus } = await usahaLapangan(u, id);
    if (!pemutus) throw new Error('Penutupan disahkan oleh Kepala Unit atau Pimpinan Cabang yang membagi tugasnya');
    const ada = await q.get('SELECT status FROM penutupan WHERE id_pelaku = ?', id);
    if (ada?.status !== 'menunggu') throw new Error('Tidak ada usulan tutup yang menunggu untuk usaha ini');
    const cat = teks(catatan, 300);
    if (!setuju && cat.length < 10) throw new Error('Tulis alasan menolak supaya petugas tahu langkah berikutnya');
    const status = setuju ? 'disahkan' : 'ditolak';
    await q.run(`UPDATE penutupan SET status = ?, pemutus = ?, waktu_putus = ?, catatan_pemutus = ? WHERE id_pelaku = ?`,
      status, u.nama, new Date().toISOString(), cat || null, id);
    await catatData(id, 'penutupan', 'menunggu', status, u, cat || null);
    await catatJejak(u, 'Kunjungan · putus tutup', [id]);
    return { id, status };
  };

  /* Membuka lagi: pimpinan untuk yang sudah ditutup, atau pengusul membatalkan usulannya sendiri. */
  fn.bukaTutup = async (u, id) => {
    const { pemutus } = await usahaLapangan(u, id);
    const ada = await q.get('SELECT status, oleh FROM penutupan WHERE id_pelaku = ?', id);
    if (!ada || !['menunggu', 'disahkan'].includes(ada.status)) throw new Error('Usaha ini tidak sedang ditutup');
    if (!pemutus && !(ada.status === 'menunggu' && ada.oleh === u.nama))
      throw new Error('Yang membuka lagi adalah Kepala Unit atau Pimpinan Cabang');
    await q.run(`UPDATE penutupan SET status = 'dibuka', pemutus = ?, waktu_putus = ? WHERE id_pelaku = ?`, u.nama, new Date().toISOString(), id);
    await catatData(id, 'penutupan', ada.status, 'dibuka', u);
    await catatJejak(u, 'Kunjungan · buka lagi', [id]);
    return { id, status: 'dibuka' };
  };

  /* ================= Tambah data (keputusan Rafi, 17 Nov 2026) =================
     Yang menambah adalah yang paling tahu datanya:
       RM CB  : membuat rantai baru dan mengunggah daftar jaringan dari anchor (kerja sama
                anchor dipegang RM CB, jadi daftarnya juga masuk lewat dia)
       Mantri : menambah usaha temuan lapangan, wajib foto, lalu diputus di Pencocokan
       Admin  : menambah unit BRI dan petugasnya
     Nama kabupaten dicocokkan dengan berkas batas wilayah di peramban (berkasnya ada di sana);
     server memeriksa ulang bentuk dan batas wajarnya. */
  const PERAN_UNGGAH = ['RM_CB', 'ADMIN'];
  const MAKS_UNGGAH = 500;
  const MAKS_AKURASI_GPS = 100;   // meter
  const dalamIndonesia = (lat, lng) => Number.isFinite(lat) && Number.isFinite(lng)
    && lat >= -11.5 && lat <= 6.5 && lng >= 94 && lng <= 141.5;
  const teks = (s, maks = 120) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, maks);
  const kunciNama = (s) => teks(s).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const cap = () => Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();

  function angkaBoleh(x, min, maks, nama) {
    if (x === null || x === undefined || String(x).trim() === '') return null;
    /* Excel berbahasa Indonesia menulis 2,5 dan 1.250; Excel berbahasa Inggris 2.5 dan 1,250. */
    let s = String(x).trim().replace(/\s/g, '');
    if (s.includes(',')) s = /,\d{3}$/.test(s) && !s.includes('.') ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    const n = Number(s);
    if (!Number.isFinite(n) || n < min || n > maks) throw new Error(`${nama} harus angka ${angkaID(min)} sampai ${angkaID(maks)}`);
    return n;
  }
  function periksaTempat(t, nama = 'Lokasi') {
    const lat = Number(t?.lat), lng = Number(t?.lng);
    if (!teks(t?.kabupaten_kota) || !teks(t?.provinsi)) throw new Error(`${nama}: kabupaten/kota tidak dikenali`);
    if (!dalamIndonesia(lat, lng)) throw new Error(`${nama}: titiknya di luar Indonesia`);
    return { kabupaten_kota: teks(t.kabupaten_kota, 80), provinsi: teks(t.provinsi, 60), lat: +lat.toFixed(5), lng: +lng.toFixed(5) };
  }
  function periksaGps(g) {
    const lat = Number(g?.lat), lng = Number(g?.lng), akurasi = Number(g?.akurasi);
    if (!dalamIndonesia(lat, lng)) throw new Error('Titik GPS di luar Indonesia');
    if (Number.isFinite(akurasi) && akurasi > MAKS_AKURASI_GPS)
      throw new Error(`Sinyal GPS kurang tepat (±${Math.round(akurasi)} m). Coba lagi di luar ruangan.`);
    return { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
  }
  const unitTerdekat = (units, lat, lng) => {
    const k = Math.cos(lat * Math.PI / 180);
    const jarak = (x) => (x.lat - lat) ** 2 + ((x.lng - lng) * k) ** 2;
    return units.reduce((a, b) => (jarak(b) < jarak(a) ? b : a));
  };

  const KOLOM_BARU = ['id_pelaku', 'id_rantai', 'lapisan', 'nama_badan_usaha', 'alamat', 'lat', 'lng', 'kode_wilayah',
    'kabupaten_kota', 'provinsi', 'induk_pelaku', 'unit_bri_terdekat', 'status_nasabah_bri', 'dasar_pemrosesan',
    'tanggal_pembaruan_data', 'tahun_berdiri', 'frekuensi_pembelian', 'volume_pembelian_ton', 'kantor_penanganan',
    'sudah_dikunjungi', 'sumber_masuk', 'lokasi', 'dimasukkan_oleh', 'dimasukkan', 'kecamatan'];
  /* Potensi CASA dan pinjaman boleh ikut berkas daftar anchor (mentoring 4, 9 Des 2026). */
  const KOLOM_UNGGAH = [...KOLOM_BARU, 'potensi_casa_rp', 'potensi_pinjaman_rp', 'potensi_oleh', 'potensi_waktu'];
  /* D1 membatasi 100 nilai per perintah: 24 kolom x 4 baris = 96. */
  function perintahSisip(tabel, kolom, baris) {
    const per = Math.max(1, Math.floor(100 / kolom.length));
    const hasil = [];
    for (let i = 0; i < baris.length; i += per) {
      const bagian = baris.slice(i, i + per);
      hasil.push([`INSERT INTO ${tabel} (${kolom.join(',')}) VALUES ${bagian.map(() => `(${kolom.map(() => '?').join(',')})`).join(',')}`,
        bagian.flatMap(b => kolom.map(k => b[k] ?? null))]);
    }
    return hasil;
  }

  /* RM CB membuat rantai baru: anchor, sektor, dan sebutan tiga tingkatan di bawahnya. */
  fn.buatRantai = async (u, isian = {}) => {
    if (!PERAN_UNGGAH.includes(u.peran)) throw new Error('Rantai baru dibuat oleh RM Corporate Banking');
    const anchor = teks(isian.anchor, 80), sektor = teks(isian.sektor, 60);
    if (!anchor) throw new Error('Isi nama anchor');
    if (!sektor) throw new Error('Isi sektornya');
    const sebut = [1, 2, 3].map(i => teks(isian['l' + i], 40));
    if (sebut.some(s => !s)) throw new Error('Isi sebutan ketiga tingkatan, misalnya Distributor, Kios, Petani');
    if (new Set(sebut.map(s => s.toLowerCase())).size < 3) throw new Error('Sebutan ketiga tingkatan harus berbeda');
    if (await q.get('SELECT 1 x FROM rantai WHERE lower(anchor) = lower(?)', anchor)) throw new Error(`Rantai ${anchor} sudah ada`);
    const t = periksaTempat(isian.kantorPusat, 'Kantor pusat anchor');
    const units = await q.all('SELECT * FROM unit_bri');
    if (!units.length) throw new Error('Belum ada unit BRI. Admin perlu menambah unit dulu.');
    const id = 'R-' + (kunciNama(anchor).replace(/ /g, '').toUpperCase().slice(0, 10) || 'BARU') + '-' + cap().slice(-4);
    const urut = (await q.get('SELECT MAX(urutan) m FROM rantai'))?.m ?? 0;
    const sekarang = new Date().toISOString();
    await q.batch([
      [`INSERT INTO rantai (id_rantai,nama,anchor,sektor,urutan,kode_l1,nama_l1,kantor_l1,kode_l2,nama_l2,kantor_l2,
          kode_l3,nama_l3,kantor_l3,status_data,sumber_data,satuan_volume,pelaku_didaftarkan,catatan)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [id, anchor, anchor, sektor, urut + 1, sebut[0], sebut[0], 'Kantor Wilayah', sebut[1], sebut[1], 'Kantor Cabang',
          sebut[2], sebut[2], 'Unit', 'menunggu', `Daftar jaringan dari ${anchor}, diunggah RM Corporate Banking`,
          teks(isian.satuan, 20) || 'ton', null, `Dibuat ${u.nama.replace(' (contoh)', '')}, ${hariIni()}`]],
      ...perintahSisip('pelaku', KOLOM_BARU, [{
        id_pelaku: `${id}-A0`, id_rantai: id, lapisan: 'L0', nama_badan_usaha: anchor, alamat: `Kantor pusat, ${t.kabupaten_kota}`,
        lat: t.lat, lng: t.lng, kode_wilayah: '', kabupaten_kota: t.kabupaten_kota, provinsi: t.provinsi,
        unit_bri_terdekat: unitTerdekat(units, t.lat, t.lng).nama_unit, status_nasabah_bri: 'simpanan',
        dasar_pemrosesan: 'kontrak_kerja_sama', tanggal_pembaruan_data: hariIni(), kantor_penanganan: 'Corporate Banking',
        sudah_dikunjungi: 1, sumber_masuk: 'daftar_anchor', lokasi: 'perkiraan', dimasukkan_oleh: u.nama, dimasukkan: sekarang,
      }]),
    ]);
    if (u.token) await q.run('UPDATE sesi SET rantai_aktif=? WHERE token=?', id, u.token);
    await catatJejak(u, 'Tambah data · rantai baru', [`${id}-A0`]);
    return { id, nama: anchor, l1: sebut[0], l2: sebut[1], l3: sebut[2] };
  };

  /* RM CB mengunggah daftar jaringan dari anchor. Tanpa `simpan`, hanya diperiksa (pratinjau).
     Usaha yang sudah ada (nama dan kabupaten sama) dilewati, bukan ditimpa, supaya catatan
     kunjungan Mantri tidak hilang. Baris bermasalah tidak ikut disimpan. */
  fn.unggahDaftar = async (u, idRantai, baris, simpan = false) => {
    if (!PERAN_UNGGAH.includes(u.peran)) throw new Error('Daftar dari anchor diunggah oleh RM Corporate Banking');
    const c = await q.get('SELECT * FROM rantai WHERE id_rantai = ?', idRantai);
    if (!c) throw new Error('Rantai tidak dikenali');
    if (!Array.isArray(baris) || !baris.length) throw new Error('Berkasnya kosong');
    if (baris.length > MAKS_UNGGAH) throw new Error(`Paling banyak ${MAKS_UNGGAH} baris sekali unggah. Pecah berkasnya jadi beberapa.`);
    const units = await q.all('SELECT * FROM unit_bri');
    if (!units.length) throw new Error('Belum ada unit BRI. Admin perlu menambah unit dulu.');

    const sebutan = { L1: c.kode_l1, L2: c.kode_l2, L3: c.kode_l3 };
    const kodeLapisan = { l1: 'L1', l2: 'L2', l3: 'L3', 1: 'L1', 2: 'L2', 3: 'L3',
      [kunciNama(c.kode_l1)]: 'L1', [kunciNama(c.kode_l2)]: 'L2', [kunciNama(c.kode_l3)]: 'L3',
      [kunciNama(c.nama_l1)]: 'L1', [kunciNama(c.nama_l2)]: 'L2', [kunciNama(c.nama_l3)]: 'L3' };
    const ada = await q.all('SELECT id_pelaku, lapisan, nama_badan_usaha, kabupaten_kota FROM pelaku WHERE id_rantai = ?', idRantai);
    const anchor = ada.find(p => p.lapisan === 'L0');
    if (!anchor) throw new Error('Rantai ini belum punya data anchor');
    const kunciAda = new Set(ada.map(p => kunciNama(p.nama_badan_usaha) + '|' + kunciNama(p.kabupaten_kota)));
    const induk = { L1: new Map(), L2: new Map() };
    const catatInduk = (lap, nama, id) => { if (induk[lap]) induk[lap].set(kunciNama(nama), [...(induk[lap].get(kunciNama(nama)) || []), id]); };
    for (const p of ada) catatInduk(p.lapisan, p.nama_badan_usaha, p.id_pelaku);

    /* Wilayah kerja (mentoring 17 Nov 2026): bila kecamatannya sudah dimiliki sebuah unit, usaha jatuh ke
       unit itu. Kecamatan baru diberikan ke unit terdekat dan dicatat sebagai wilayah kerja baru. */
    const wilayah = new Map((await q.all('SELECT * FROM wilayah_kerja')).map(w => [kunciNama(w.kabupaten_kota) + '|' + kunciNama(w.kecamatan), w.nama_unit]));
    const unitPer = new Map(units.map(x => [x.nama_unit, x]));
    const wilayahBaru = [];
    const masalah = [], dilewati = [], siap = [];
    const urutan = baris.map((b, i) => ({ b: b || {}, no: i + 2, lap: kodeLapisan[kunciNama(b?.jenis)] }));
    for (const x of urutan) if (!x.lap) masalah.push({ no: x.no, nama: teks(x.b.nama) || '—',
      alasan: `Jenis "${teks(x.b.jenis) || 'kosong'}" tidak dikenal. Pakai ${c.kode_l1}, ${c.kode_l2}, atau ${c.kode_l3}.` });
    /* Distributor diproses dulu, lalu kios, lalu petani, supaya "ambil dari" bisa menunjuk
       usaha yang ada di berkas yang sama. */
    const sekarang = new Date().toISOString(), tanda = cap();
    for (const x of urutan.filter(x => x.lap).sort((a, b) => a.lap.localeCompare(b.lap) || a.no - b.no)) {
      const { b, no, lap } = x;
      try {
        const nama = teks(b.nama);
        if (!nama) throw new Error('Nama usaha kosong');
        if (!teks(b.kabupaten_kota)) throw new Error(teks(b.kab_asli)
          ? `Kabupaten/kota "${teks(b.kab_asli)}" tidak dikenali. Tulis seperti "Karawang" atau "Kota Bekasi".`
          : 'Kolom kabupaten_kota kosong');
        const t = periksaTempat(b, 'Lokasi');
        const kunci = kunciNama(nama) + '|' + kunciNama(t.kabupaten_kota);
        if (kunciAda.has(kunci)) { dilewati.push({ no, nama, alasan: 'sudah ada di rantai ini' }); continue; }
        let idInduk = anchor.id_pelaku;
        if (lap !== 'L1') {
          const atas = lap === 'L2' ? 'L1' : 'L2';
          if (!teks(b.induk)) throw new Error(`Kolom ambil_dari kosong: isi nama ${sebutan[atas].toLowerCase()} tempat usaha ini mengambil barang`);
          const calon = induk[atas].get(kunciNama(b.induk));
          if (!calon) throw new Error(`${sebutan[atas]} "${teks(b.induk)}" tidak ada di daftar`);
          if (calon.length > 1) throw new Error(`Ada ${calon.length} ${sebutan[atas].toLowerCase()} bernama "${teks(b.induk)}". Bedakan namanya.`);
          idInduk = calon[0];
        }
        const kec = teks(b.kecamatan, 60).replace(/^(kecamatan|kec\.?)\s+/i, '');
        const kunciW = kunciNama(t.kabupaten_kota) + '|' + kunciNama(kec);
        let unit = unitPer.get(wilayah.get(kunciW)) || unitPer.get(wilayah.get(kunciNama(t.kabupaten_kota) + '|'));
        if (!unit) {
          unit = unitTerdekat(units, t.lat, t.lng);
          wilayah.set(kunciW, unit.nama_unit);
          wilayahBaru.push({ kabupaten_kota: t.kabupaten_kota, kecamatan: kec, nama_unit: unit.nama_unit, diubah: sekarang, diubah_oleh: u.nama });
        }
        const id = `${idRantai}-${lap}-U${tanda}${String(siap.length + 1).padStart(3, '0')}`;
        siap.push({
          id_pelaku: id, id_rantai: idRantai, lapisan: lap, nama_badan_usaha: nama,
          alamat: [teks(b.alamat, 150), teks(b.desa, 60) && 'Desa ' + teks(b.desa, 60), teks(b.kecamatan, 60) && 'Kec. ' + teks(b.kecamatan, 60)]
            .filter(Boolean).join(', ') || null,
          lat: t.lat, lng: t.lng, kode_wilayah: '', kabupaten_kota: t.kabupaten_kota, provinsi: t.provinsi,
          induk_pelaku: idInduk, unit_bri_terdekat: unit.nama_unit, status_nasabah_bri: 'belum',
          dasar_pemrosesan: 'kontrak_kerja_sama', tanggal_pembaruan_data: hariIni(),
          tahun_berdiri: angkaBoleh(b.tahun_berdiri, 1900, new Date().getFullYear(), 'Tahun berdiri'),
          frekuensi_pembelian: angkaBoleh(b.kali_belanja, 0, 1000, 'Kali belanja per bulan'),
          volume_pembelian_ton: angkaBoleh(b.belanja, 0, 1e7, 'Belanja per bulan'),
          kantor_penanganan: lap === 'L1' ? c.kantor_l1 : lap === 'L2' ? unit.kantor_cabang : unit.nama_unit,
          sudah_dikunjungi: 0, sumber_masuk: 'daftar_anchor', lokasi: 'perkiraan', dimasukkan_oleh: u.nama, dimasukkan: sekarang,
          kecamatan: kec || null, _induk: teks(b.induk),
          potensi_casa_rp: angkaBoleh(b.potensi_casa, 0, 1e13, 'Potensi CASA'),
          potensi_pinjaman_rp: angkaBoleh(b.potensi_pinjaman, 0, 1e13, 'Potensi pinjaman'),
        });
        const akhir = siap[siap.length - 1];
        if (akhir.potensi_casa_rp !== null || akhir.potensi_pinjaman_rp !== null) { akhir.potensi_oleh = u.nama; akhir.potensi_waktu = sekarang; }
        kunciAda.add(kunci);
        catatInduk(lap, nama, id);
      } catch (e) {
        masalah.push({ no, nama: teks(b.nama) || '—', alasan: e.message });
      }
    }

    if (simpan && siap.length) {
      await q.batch([
        ...perintahSisip('wilayah_kerja', ['kabupaten_kota', 'kecamatan', 'nama_unit', 'diubah', 'diubah_oleh'], wilayahBaru),
        ...perintahSisip('pelaku', KOLOM_UNGGAH, siap),
        ...perintahSisip('daftar_resmi_principal', ['id_rantai', 'nama_badan_usaha', 'lapisan', 'induk', 'berlaku_sejak'],
          siap.map(p => ({ id_rantai: idRantai, nama_badan_usaha: p.nama_badan_usaha, lapisan: p.lapisan,
            induk: p.lapisan === 'L1' ? c.anchor : p._induk, berlaku_sejak: hariIni() }))),
      ]);
      await catatJejak(u, 'Tambah data · unggah daftar anchor', siap.map(p => p.id_pelaku));
    }
    const urutNo = (a, b) => a.no - b.no;
    return {
      rantai: c.nama, simpan: !!simpan && siap.length > 0,
      siap: siap.length,
      perJenis: ['L1', 'L2', 'L3'].map(l => ({ lapisan: l, sebutan: sebutan[l], jumlah: siap.filter(p => p.lapisan === l).length })),
      dilewati: dilewati.sort(urutNo).slice(0, 100), jumlahDilewati: dilewati.length,
      masalah: masalah.sort(urutNo).slice(0, 100), jumlahMasalah: masalah.length,
    };
  };

  /* Pilihan untuk formulir temuan lapangan: perusahaan induk yang dipegang unit ini dan
     usaha yang bisa disebut sebagai tempat mengambil barang. */
  /* Unit tempat usaha temuan dicatat: unit petugas itu, atau untuk petugas cabang, unit cabangnya yang
     paling dekat dengan titik GPS. */
  async function unitPetugas(u, titik) {
    if (u.lingkup_unit) return q.get('SELECT * FROM unit_bri WHERE nama_unit = ?', u.lingkup_unit);
    const units = await q.all('SELECT * FROM unit_bri WHERE kantor_cabang = ?', u.lingkup_cabang);
    if (!units.length) return null;
    return titik ? unitTerdekat(units, titik.lat, titik.lng) : units[0];
  }
  fn.pilihanTemuan = async (u) => {
    if (!PELAKSANA.includes(u.peran)) throw new Error('Temuan lapangan dicatat oleh petugas cabang atau unit');
    const semua = await daftarRantaiPeran(u);
    const unit = await unitPetugas(u, null);
    const diCabang = !u.lingkup_unit;
    const atas = await q.all(`SELECT id_pelaku, id_rantai, lapisan, nama_badan_usaha, kabupaten_kota FROM pelaku
      WHERE (lapisan = 'L2' AND ${diCabang ? 'kantor_penanganan = ?' : 'unit_bri_terdekat = ?'}) OR (lapisan = 'L1' AND provinsi = ?) ORDER BY nama_badan_usaha`,
      diCabang ? u.lingkup_cabang : u.lingkup_unit, unit?.provinsi ?? '');
    return {
      unit: unit ? { nama: diCabang ? u.lingkup_cabang : unit.nama_unit, wilayah: unit.kabupaten_kota } : null,
      /* Usulan dari bawah (mentoring 17 Nov 2026): RM cabang boleh mengusulkan usaha seukuran distributor. */
      lapisanBoleh: ['RM_CABANG', 'CABANG'].includes(u.peran) ? ['L1', 'L2'] : ['L2', 'L3'],
      rantai: semua.map(c => ({
        id: c.id_rantai, nama: c.nama, anchor: c.anchor, l1: c.kode_l1, l2: c.kode_l2, l3: c.kode_l3,
        indukL2: atas.filter(p => p.id_rantai === c.id_rantai && p.lapisan === 'L1').map(p => ({ id: p.id_pelaku, nama: p.nama_badan_usaha })),
        indukL3: atas.filter(p => p.id_rantai === c.id_rantai && p.lapisan === 'L2').map(p => ({ id: p.id_pelaku, nama: p.nama_badan_usaha })),
      })),
    };
  };

  /* Mantri atau Kepala Unit menemukan usaha di lapangan yang belum ada di daftar anchor.
     Langsung tercatat sudah didatangi (fotonya bukti), lalu masuk antrean Pencocokan sebagai
     "perlu ditinjau" sampai Kepala Unit, RM CB, atau anchor memutuskannya. */
  fn.tambahTemuan = async (u, isian = {}) => {
    if (!PELAKSANA.includes(u.peran)) throw new Error('Temuan lapangan dicatat oleh petugas cabang atau unit');
    wajib(u, 'B', 'penuh');
    const c = (await daftarRantaiPeran(u)).find(r => r.id_rantai === isian.rantai);
    if (!c) throw new Error('Pilih perusahaan induknya');
    const lap = isian.lapisan;
    const lapisanBoleh = ['RM_CABANG', 'CABANG'].includes(u.peran) ? ['L1', 'L2'] : ['L2', 'L3'];
    if (!lapisanBoleh.includes(lap)) throw new Error('Pilih jenis usahanya');
    /* Klaim potensi dari lapangan: disimpan sebagai klaim sampai diverifikasi tim di atas. */
    const klaim = angkaBoleh(isian.nilaiRp, 0, 1e13, 'Belanja ke anchor per bulan');
    const nama = teks(isian.nama);
    if (!nama) throw new Error('Isi nama usaha');
    const alamat = teks(isian.alamat, 200);
    if (!alamat) throw new Error('Isi alamatnya');
    if (!isian.foto) throw new Error('Foto bukti wajib dilampirkan');
    periksaFoto(isian.foto);
    const gps = isian.gps ? periksaGps(isian.gps) : null;
    const unit = await unitPetugas(u, gps);
    if (!unit) throw new Error('Unit Anda belum terdaftar. Hubungi Admin.');
    const titik = gps || { lat: unit.lat, lng: unit.lng };
    if (await q.get(`SELECT 1 x FROM pelaku WHERE id_rantai = ? AND lower(nama_badan_usaha) = lower(?) AND unit_bri_terdekat = ?`,
      c.id_rantai, nama, unit.nama_unit)) throw new Error(`${nama} sudah ada di daftar unit ini`);

    let idInduk = (await q.get(`SELECT id_pelaku FROM pelaku WHERE id_rantai = ? AND lapisan = 'L0'`, c.id_rantai))?.id_pelaku ?? null;
    if (isian.induk) {
      const pil = await fn.pilihanTemuan(u);
      const r = pil.rantai.find(x => x.id === c.id_rantai);
      if (lap === 'L1' || ![...(lap === 'L2' ? r.indukL2 : r.indukL3)].some(p => p.id === isian.induk)) throw new Error('Tempat mengambil barang tidak dikenal');
      idInduk = isian.induk;
    }
    const a = await atur();
    const skorTinjau = Math.max(a.ambang_tinjau, Math.min(a.ambang_cocok - 1, Math.round((a.ambang_tinjau + a.ambang_cocok) / 2)));
    const sekarang = new Date().toISOString(), hari = hariIni();
    const id = `${c.id_rantai}-${lap}-T${cap()}`;
    const idr = 'R-T-' + cap(), sebut = lap === 'L1' ? c.kode_l1 : lap === 'L2' ? c.kode_l2 : c.kode_l3;
    const kantor = lap === 'L3' ? unit.nama_unit : lap === 'L2' ? unit.kantor_cabang : c.kantor_l1;
    await q.batch([
      ...perintahSisip('pelaku', [...KOLOM_BARU, 'asal_nilai', 'nilai_klaim_rp'], [{
        id_pelaku: id, id_rantai: c.id_rantai, lapisan: lap, nama_badan_usaha: nama, alamat,
        lat: titik.lat, lng: titik.lng, kode_wilayah: unit.kode_wilayah || '', kabupaten_kota: unit.kabupaten_kota, provinsi: unit.provinsi,
        induk_pelaku: idInduk, unit_bri_terdekat: unit.nama_unit, status_nasabah_bri: 'belum',
        dasar_pemrosesan: 'persetujuan_pemilik_usaha', tanggal_pembaruan_data: hari,
        kantor_penanganan: kantor, sudah_dikunjungi: 1,
        sumber_masuk: 'temuan_lapangan', lokasi: gps ? 'gps' : 'perkiraan', dimasukkan_oleh: u.nama, dimasukkan: sekarang,
        asal_nilai: klaim === null ? 'anchor' : 'klaim', nilai_klaim_rp: klaim,
      }]),
      ['INSERT INTO foto_kunjungan (id_pelaku, data, diambil, oleh) VALUES (?,?,?,?)', [id, isian.foto, sekarang, u.nama]],
      [`INSERT INTO rujukan (id_rujukan,id_pelaku,unit_penerima,nama_mantri_penanggung_jawab,tanggal_dirujuk,tanggal_diterima_unit,tanggal_dikunjungi)
        VALUES (?,?,?,?,?,?,?)`, [idr, id, lap === 'L3' ? unit.nama_unit : kantor, u.nama, hari, hari, hari]],
      [`INSERT INTO validasi (id_validasi,id_pelaku,klaim_pelaku,skor_kemiripan_nama,hasil_cocok,bukti_pendukung,tanggal_validasi,diputuskan_oleh,alasan_tidak_cocok)
        VALUES (?,?,?,?,?,?,?,?,?)`, ['V-T-' + cap(), id, `Temuan lapangan: mengaku ${sebut.toLowerCase()} jaringan ${c.anchor}`,
        skorTinjau, 'perlu_ditinjau', 'foto kunjungan', sekarang, null, null]],
    ]);
    await catatJejak(u, 'Tambah data · temuan lapangan', [id]);
    return { id, nama };
  };

  /* Menandai titik usaha dengan GPS HP saat berada di tempat (keputusan Rafi, 17 Nov 2026).
     Menggantikan titik perkiraan. Hanya koordinat yang disimpan, tanpa riwayat perjalanan. */
  /* Koordinat yang ditempel dari Google Maps (masukan Mantri, 12 Des 2026): untuk mengoreksi titik tanpa
     harus berdiri di tempat. Disimpan sebagai 'manual', dibedakan dari 'gps'. Titik GPS dianggap paling
     tepat, jadi hanya ditimpa titik manual bila petugas menegaskannya (opsi.timpaGps). */
  fn.simpanLokasi = async (u, id, gps, opsi = {}) => {
    if (!PELAKSANA.includes(u.peran)) throw new Error('Lokasi usaha ditandai oleh Mantri atau Kepala Unit di tempat');
    const { syarat, prm } = await syaratLapangan(u);
    const p = await q.get(`SELECT lat, lng, lokasi FROM pelaku WHERE id_pelaku = ? AND ${syarat}`, id, ...prm);
    if (!p) throw new Error('Calon nasabah ini di luar wilayah Anda');
    const manual = !!opsi.manual;
    let t;
    if (manual) {
      const lat = Number(gps?.lat), lng = Number(gps?.lng);
      if (!dalamIndonesia(lat, lng)) throw new Error('Koordinat di luar Indonesia. Periksa urutannya: angka pertama lintang (mis. -6,3), kedua bujur (mis. 107,3).');
      if (p.lokasi === 'gps' && !opsi.timpaGps) throw new Error('Titik ini sudah ditandai dengan GPS di tempat. Tegaskan dulu bila ingin menggantinya.');
      t = { lat: +lat.toFixed(6), lng: +lng.toFixed(6) };
    } else t = periksaGps(gps);
    const jenis = manual ? 'manual' : 'gps';
    await q.run(`UPDATE pelaku SET lat = ?, lng = ?, lokasi = ? WHERE id_pelaku = ?`, t.lat, t.lng, jenis, id);
    await catatData(id, 'titik', p.lat != null ? `${p.lat},${p.lng} (${p.lokasi || 'perkiraan'})` : null, `${t.lat},${t.lng} (${jenis})`, u);
    await catatJejak(u, 'Kunjungan · tandai lokasi', [id]);
    return { ...t, lokasi: jenis };
  };

  /* ---------- Admin: unit BRI dan petugas ---------- */
  const hanyaAdmin = (u) => { if (u.peran !== 'ADMIN') throw new Error('Unit dan petugas dikelola Admin'); };
  fn.daftarUnit = async (u) => {
    hanyaAdmin(u);
    const unit = await q.all(`SELECT un.nama_unit, un.kantor_cabang, un.kabupaten_kota, un.provinsi,
        (SELECT COUNT(*) FROM pengguna g WHERE g.lingkup_unit = un.nama_unit) petugas,
        (SELECT COUNT(*) FROM pelaku p WHERE p.unit_bri_terdekat = un.nama_unit AND p.lapisan <> 'L0') calon
      FROM unit_bri un ORDER BY un.provinsi, un.nama_unit`);
    const petugas = await q.all(`SELECT nama, peran, lingkup_unit unit FROM pengguna
      WHERE peran IN ('MANTRI','KEPALA_UNIT') ORDER BY lingkup_unit, peran, nama`);
    return { unit, petugas: petugas.map(p => ({ ...p, namaPeran: NAMA_PERAN[p.peran] })) };
  };
  fn.tambahUnit = async (u, isian = {}) => {
    hanyaAdmin(u);
    let nama = teks(isian.nama, 60), kc = teks(isian.kantorCabang, 60);
    if (!nama) throw new Error('Isi nama unit');
    if (!kc) throw new Error('Isi kantor cabang induknya');
    if (!/^unit /i.test(nama)) nama = 'Unit ' + nama;
    if (!/^kc /i.test(kc)) kc = 'KC ' + kc;
    const t = periksaTempat(isian.tempat, 'Lokasi unit');
    if (await q.get('SELECT 1 x FROM unit_bri WHERE lower(nama_unit) = lower(?)', nama)) throw new Error(`${nama} sudah ada`);
    await q.run(`INSERT INTO unit_bri (nama_unit,kantor_cabang,kode_wilayah,kabupaten_kota,provinsi,lat,lng,dibuat_oleh)
      VALUES (?,?,?,?,?,?,?,?)`, nama, kc, '', t.kabupaten_kota, t.provinsi, t.lat, t.lng, u.nama);
    await catatJejak(u, 'Tambah data · unit baru', []);
    return { nama, kantorCabang: kc, wilayah: t.kabupaten_kota };
  };
  fn.tambahPetugas = async (u, isian = {}) => {
    hanyaAdmin(u);
    const nama = teks(isian.nama, 60);
    if (!nama) throw new Error('Isi nama petugas');
    if (!PELAKSANA.includes(isian.peran)) throw new Error('Pilih perannya: Mantri, Kepala Unit, RM Cabang, atau Pimpinan Cabang');
    const unit = await q.get('SELECT * FROM unit_bri WHERE nama_unit = ?', isian.unit);
    if (!unit) throw new Error('Pilih unitnya');
    const diCabang = ['CABANG', 'RM_CABANG'].includes(isian.peran);
    /* Daftar kunjungan Mantri dicari lewat namanya, jadi nama harus unik. */
    if (await q.get('SELECT 1 x FROM pengguna WHERE lower(nama) = lower(?)', nama))
      throw new Error('Nama ini sudah dipakai. Tambahkan nama belakang atau inisial.');
    if (isian.peran === 'KEPALA_UNIT' && await q.get(`SELECT 1 x FROM pengguna WHERE peran = 'KEPALA_UNIT' AND lingkup_unit = ? AND aktif = 1`, unit.nama_unit))
      throw new Error(`${unit.nama_unit} sudah punya Kepala Unit`);
    if (isian.peran === 'CABANG' && await q.get(`SELECT 1 x FROM pengguna WHERE peran = 'CABANG' AND lingkup_cabang = ? AND aktif = 1`, unit.kantor_cabang))
      throw new Error(`${unit.kantor_cabang} sudah punya Pimpinan Cabang`);
    let pin = '';
    for (let i = 0; i < 20 && !pin; i++) {
      const calon = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
      if (!(await q.get('SELECT 1 x FROM pengguna WHERE pin = ?', calon))) pin = calon;
    }
    if (!pin) throw new Error('Gagal membuat PIN. Coba lagi.');
    const a = await atur();
    const berlaku = tambahHari(a.masa_berlaku_akun || 90);
    await q.run(`INSERT INTO pengguna (id_pengguna,nama,jabatan,peran,pin,lingkup_wilayah,lingkup_unit,lingkup_principal,lingkup_rantai,
        lingkup_cabang,aktif,berlaku_sampai,dibuat,tampil_masuk) VALUES (?,?,?,?,?,?,?,?,?,?,1,?,?,0)`,
      'u-' + cap().toLowerCase(), nama, `${NAMA_PERAN[isian.peran]} ${diCabang ? unit.kantor_cabang : unit.nama_unit}`,
      isian.peran, pin, null, diCabang ? null : unit.nama_unit, null, null, diCabang ? unit.kantor_cabang : null, berlaku, hariIni());
    await catatJejak(u, 'Tambah data · petugas baru', []);
    return { nama, pin, peran: NAMA_PERAN[isian.peran], unit: diCabang ? unit.kantor_cabang : unit.nama_unit, berlakuSampai: berlaku };
  };

  /* ================= Revisi mentoring 17 Nov 2026 =================
     JARI tetap di luar sistem inti BRI: alat pelaporan dan pemantauan. Untuk setiap calon nasabah
     harus terbaca siapa mengerjakan, siapa mengawasi, siapa memutus. */

  /* ---------- Kinerja per petugas ----------
     Rasio dibandingkan dengan rekan di unit atau cabang yang sama, bukan antarwilayah, supaya petugas
     di wilayah sulit tidak dirugikan. Tanda janggal hanya petunjuk untuk diperiksa. */
  async function hitungKinerja(rows) {
    const ids = rows.map(p => p.id_pelaku);
    const [kerja, nilai, peta] = await Promise.all([pengerjaUntuk(ids), penilaianUntuk(ids), petaTanggungJawab()]);
    const per = new Map();
    for (const p of rows) {
      const r = kerja.get(p.id_pelaku);
      if (!r || !r.m) continue;
      const kelompok = p.lapisan === 'L3' ? p.unit_bri_terdekat : peta.cabangDari(p);
      const b = per.get(r.m) || { petugas: r.m, kelompok: new Map(), ditugaskan: 0, sudah: 0, hari: [], dinilai: 0, layak: 0, diputus: 0, diubah: 0, gps: 0, rp: 0, rpBelum: 0 };
      b.kelompok.set(kelompok, (b.kelompok.get(kelompok) || 0) + 1);
      b.ditugaskan++;
      b.rp += p.nilai_pembelian_rp || 0;
      if (p.sudah_dikunjungi) {
        b.sudah++;
        if (p.lokasi === 'gps') b.gps++;
        if (r.t && r.k) b.hari.push(Math.max(0, selisihHari(r.t, r.k)));
      } else b.rpBelum += p.nilai_pembelian_rp || 0;
      const n = nilai.get(p.id_pelaku);
      if (n) {
        b.dinilai++;
        const layakPetugas = n.status === 'diubah' ? n.layak_awal : n.layak;
        if (layakPetugas) b.layak++;
        if (n.status === 'disahkan' || n.status === 'diubah') b.diputus++;
        if (n.status === 'diubah') b.diubah++;
      }
      per.set(r.m, b);
    }
    const baris = [...per.values()].map(b => ({
      petugas: tanpaContoh(b.petugas), nama: b.petugas,
      kelompok: [...b.kelompok.entries()].sort((x, y) => y[1] - x[1])[0][0],
      ditugaskan: b.ditugaskan, sudah: b.sudah, porsiKunjungan: pst(b.sudah, b.ditugaskan),
      rataHari: b.hari.length ? Math.round(b.hari.reduce((s, x) => s + x, 0) / b.hari.length) : null,
      dinilai: b.dinilai, layak: b.layak, porsiLayak: pst(b.layak, b.dinilai),
      diputus: b.diputus, diubah: b.diubah, porsiDiubah: pst(b.diubah, b.diputus),
      porsiGps: pst(b.gps, b.sudah), rp: b.rp, rpBelum: b.rpBelum,
    }));
    /* rata-rata rekan sekelompok, lalu tanda janggal */
    const rata = new Map();
    for (const b of baris) {
      const m = rata.get(b.kelompok) || { layak: 0, dinilai: 0 };
      m.layak += b.layak; m.dinilai += b.dinilai; rata.set(b.kelompok, m);
    }
    for (const b of baris) {
      const m = rata.get(b.kelompok);
      const rekan = m && m.dinilai - b.dinilai > 0 ? pst(m.layak - b.layak, m.dinilai - b.dinilai) : null;
      b.porsiLayakRekan = rekan;
      b.tanda = [];
      if (b.dinilai >= 5 && rekan !== null && b.porsiLayak <= rekan - 30)
        b.tanda.push(`hampir semua dinilai tidak layak (${angkaID(Math.round(b.porsiLayak))}% layak, rekan ${angkaID(Math.round(rekan))}%)`);
      if (b.diputus >= 3 && b.porsiDiubah >= 30) b.tanda.push(`penilaiannya sering diubah pemutus (${angkaID(Math.round(b.porsiDiubah))}%)`);
      if (b.sudah >= 4 && b.porsiGps < 50) b.tanda.push(`banyak kunjungan tanpa titik GPS (${angkaID(Math.round(b.porsiGps))}% bertitik)`);
    }
    return baris.sort((x, y) => y.tanda.length - x.tanda.length || (x.porsiKunjungan ?? 0) - (y.porsiKunjungan ?? 0));
  }

  /* Usaha dalam lingkup peran di semua rantai yang boleh ia lihat, tanpa anchor. */
  async function barisLingkup(u) {
    const semua = await daftarRantaiPeran(u);
    const ids = semua.map(c => c.id_rantai);
    const D = lingkupPeran(u);
    return q.all(`SELECT * FROM pelaku WHERE id_pelaku IN (${D.sql}) AND id_rantai IN (${ids.map(() => '?').join(',')}) AND lapisan <> 'L0'`,
      ...D.params, ...ids);
  }

  fn.kinerja = async (u) => {
    if (!['KEPALA_UNIT', 'CABANG', 'RO', 'RM_CB', 'ADMIN'].includes(u.peran)) throw new Error(`${NAMA_PERAN[u.peran]} tidak berhak membuka Kinerja petugas`);
    /* Kepala Unit mengawasi Mantri untuk usaha paling bawah; kios dan distributor diawasi tingkat di atasnya. */
    const rows = (await barisLingkup(u)).filter(p => u.peran === 'KEPALA_UNIT' ? p.lapisan === 'L3'
      : u.peran === 'CABANG' ? p.lapisan === 'L2' || p.lapisan === 'L3' : true);
    const baris = await hitungKinerja(rows);
    const janggal = baris.filter(b => b.tanda.length);
    await catatJejak(u, 'Kinerja petugas', []);
    return {
      baris,
      insight: !baris.length ? 'Belum ada petugas yang memegang calon nasabah di lingkup Anda.'
        : janggal.length ? `${janggal.length} petugas perlu diperiksa: ${janggal.slice(0, 2).map(b => b.petugas).join(' dan ')}${janggal.length > 2 ? ', dan lainnya' : ''}.`
        : 'Tidak ada pola janggal pada penilaian petugas.',
      angka: [
        { nama: 'Petugas', nilai: baris.length, satuan: 'memegang calon nasabah' },
        { nama: 'Perlu diperiksa', nilai: janggal.length, satuan: 'petugas bertanda janggal', nada: 'perhatian' },
        { nama: 'Rata-rata hari sampai didatangi', nilai: (() => { const h = baris.filter(b => b.rataHari !== null);
            return h.length ? Math.round(h.reduce((s, b) => s + b.rataHari, 0) / h.length) : null; })(), satuan: 'sejak ditugaskan' },
      ],
    };
  };

  /* ---------- Rekap cabang (peran baru) ---------- */
  fn.rekapCabang = async (u) => {
    if (!['CABANG', 'ADMIN'].includes(u.peran)) throw new Error('Rekap cabang untuk Pimpinan Cabang');
    const a = await atur();
    /* Cabang mengurus kios (L2) dan usaha paling bawah (L3); distributor (L1) dipegang kantor wilayah. */
    const rows = (await barisLingkup(u)).filter(p => p.lapisan === 'L2' || p.lapisan === 'L3');
    const ids = rows.map(p => p.id_pelaku);
    const [kerja, nilai] = await Promise.all([pengerjaUntuk(ids), penilaianUntuk(ids)]);
    /* Kolom tabel sama dengan blok Status calon nasabah (mentoring 4): belum ada petugas, ada petugas
       tetapi belum didatangi (terlambat sebagai bagiannya), sudah didatangi. Ketiganya = calon nasabah. */
    const per = new Map();
    const kosong = (kantor) => ({ kantor, calon: 0, tanpa: 0, keUnit: 0, tugas: 0, lewat: 0, sudah: 0, menunggu: 0, casa: 0, pinjaman: 0 });
    for (const p of rows) {
      const r = kerja.get(p.id_pelaku);
      /* Kios yang diserahkan ke unit dihitung di baris unit itu. */
      const kunci = p.lapisan === 'L2' ? (String(r?.up || '').startsWith('Unit ') ? r.up : 'Kios dan toko (cabang)') : p.unit_bri_terdekat;
      const b = per.get(kunci) || kosong(kunci);
      const { g, lewat } = golongkan(p, r, a);
      b.calon++; b[g]++;
      if (lewat) b.lewat++;
      if (g === 'tanpa' && p.lapisan === 'L2' && kunci !== 'Kios dan toko (cabang)') b.keUnit++;
      if (g === 'sudah' && nilai.get(p.id_pelaku)?.status === 'menunggu') b.menunggu++;
      b.casa += p.potensi_casa_rp || 0; b.pinjaman += p.potensi_pinjaman_rp || 0;
      per.set(kunci, b);
    }
    const baris = [...per.values()].sort((x, y) => y.tanpa - x.tanpa || y.lewat - x.lewat);
    const jml = (k) => baris.reduce((s, b) => s + b[k], 0);
    const petugas = await hitungKinerja(rows);
    await catatJejak(u, 'Rekap cabang', []);
    return {
      cabang: u.lingkup_cabang, baris, petugas, tenggat: a.tenggat_kunjungan,
      insight: !rows.length ? 'Belum ada calon nasabah di cabang ini.'
        : jml('tanpa') ? `Paling banyak belum ada petugas: ${baris[0].kantor}.` : jml('lewat') ? `${jml('lewat')} kunjungan terlambat.` : '',
      /* Angka utama ada di blok Status calon nasabah di atas tabel. */
      angka: [],
    };
  };

  /* ---------- Pemeriksaan silang untuk pemutus ----------
     "Jangan hanya percaya pada satu sumber. Pemutus harus bisa memeriksa ulang." (Pak Teguh) */
  fn.pemeriksaan = async (u) => {
    const P = lingkupPemutus(u), V = lingkupVerifikasi(u);
    if (!P && !V) throw new Error(`${NAMA_PERAN[u.peran]} tidak memutus penilaian maupun memverifikasi potensi`);
    const semua = await daftarRantaiPeran(u);
    const IL = Object.fromEntries(semua.map(c => [c.id_rantai, infoLapisan(c)]));
    const namaR = Object.fromEntries(semua.map(c => [c.id_rantai, c.nama]));
    const izin = semua.map(c => c.id_rantai);
    const dalamRantai = `id_rantai IN (${izin.map(() => '?').join(',')})`;
    const ringkas = (p, extra = {}) => ({ id: p.id_pelaku, nama: p.nama_badan_usaha, rantai: p.id_rantai, rantaiNama: namaR[p.id_rantai],
      jenis: IL[p.id_rantai]?.[p.lapisan]?.kode, wilayah: p.kabupaten_kota, kecamatan: p.kecamatan, ...extra });
    let antrean = [], cekUlang = [], selesai = [];
    if (P) {
      const rows = await q.all(`SELECT p.*, n.layak n_layak, n.alasan n_alasan, n.oleh n_oleh, n.waktu n_waktu, n.status n_status,
          n.pemutus n_pemutus, n.waktu_putus n_putus, n.catatan_pemutus n_catatan, n.layak_awal n_awal
        FROM penilaian n JOIN pelaku p ON p.id_pelaku = n.id_pelaku
        WHERE p.id_pelaku IN (${P.sql}) AND p.${dalamRantai} ORDER BY n.waktu`, ...P.params, ...izin);
      const isi = (p) => ringkas(p, { layak: !!p.n_layak, alasan: p.n_alasan, oleh: tanpaContoh(p.n_oleh), waktu: p.n_waktu,
        status: p.n_status, pemutus: tanpaContoh(p.n_pemutus), waktuPutus: p.n_putus, catatan: p.n_catatan,
        layakAwal: p.n_awal === null ? null : !!p.n_awal });
      antrean = rows.filter(p => p.n_status === 'menunggu').map(isi);
      cekUlang = rows.filter(p => p.n_status === 'cek_ulang').map(isi);
      selesai = rows.filter(p => p.n_status === 'disahkan' || p.n_status === 'diubah')
        .sort((x, y) => String(y.n_putus).localeCompare(String(x.n_putus))).slice(0, 30).map(isi);
    }
    let verifikasi = [];
    if (V) {
      const a = await atur();
      const klaim = await q.all(`SELECT * FROM pelaku WHERE asal_nilai = 'klaim' AND id_pelaku IN (${V.sql}) AND ${dalamRantai}`, ...V.params, ...izin);
      for (const p of klaim) {
        const tengah = await nilaiTengah(p.id_rantai, p.lapisan, p.provinsi);
        const kali = tengah ? p.nilai_klaim_rp / tengah : null;
        verifikasi.push(ringkas(p, { klaim: p.nilai_klaim_rp, tengah, kali: kali === null ? null : Math.round(kali * 10) / 10,
          janggal: kali !== null && kali > a.ambang_klaim, oleh: tanpaContoh(p.dimasukkan_oleh), waktu: p.dimasukkan }));
      }
      verifikasi.sort((x, y) => (y.janggal - x.janggal) || ((y.kali ?? 0) - (x.kali ?? 0)));
    }
    await catatJejak(u, 'Pemeriksaan', [...antrean, ...verifikasi].map(x => x.id));
    const janggal = verifikasi.filter(v => v.janggal).length;
    return {
      bolehPutus: !!P, bolehVerifikasi: !!V, antrean, cekUlang, selesai, verifikasi,
      insight: [antrean.length ? `${antrean.length} penilaian menunggu putusan Anda.` : P ? 'Tidak ada penilaian yang menunggu putusan Anda.' : '',
        verifikasi.length ? `${verifikasi.length} klaim potensi perlu diverifikasi${janggal ? `, ${janggal} di antaranya janggal` : ''}.` : ''].filter(Boolean).join(' '),
      angka: [
        ...(P ? [{ nama: 'Menunggu putusan', nilai: antrean.length, satuan: 'penilaian layak', nada: 'perhatian' },
          { nama: 'Diminta cek ulang', nilai: cekUlang.length, satuan: 'menunggu petugas' }] : []),
        ...(V ? [{ nama: 'Klaim potensi', nilai: verifikasi.length, satuan: `${janggal} janggal`, nada: janggal ? 'bahaya' : null }] : []),
      ],
    };
  };

  async function nilaiTengah(idRantai, lapisan, provinsi) {
    let d = await q.all(`SELECT nilai_pembelian_rp n FROM pelaku WHERE id_rantai = ? AND lapisan = ? AND provinsi = ?
      AND nilai_pembelian_rp IS NOT NULL ORDER BY nilai_pembelian_rp`, idRantai, lapisan, provinsi);
    if (d.length < 5) d = await q.all(`SELECT nilai_pembelian_rp n FROM pelaku WHERE id_rantai = ? AND lapisan = ?
      AND nilai_pembelian_rp IS NOT NULL ORDER BY nilai_pembelian_rp`, idRantai, lapisan);
    return d.length ? d[Math.floor(d.length / 2)].n : null;
  }

  /* Lembar periksa: semua sumber berdampingan untuk satu usaha. */
  fn.lembarPeriksa = async (u, id) => {
    const P = lingkupPemutus(u), V = lingkupVerifikasi(u);
    const dalam = async (L) => L && await q.get(`SELECT 1 x FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${L.sql})`, id, ...L.params);
    if (!(await dalam(P)) && !(await dalam(V))) throw new Error('Usaha ini di luar yang Anda putus atau verifikasi');
    const a = await atur();
    const p = await q.get('SELECT * FROM pelaku WHERE id_pelaku = ?', id);
    const c = await q.get('SELECT * FROM rantai WHERE id_rantai = ?', p.id_rantai);
    const IL = infoLapisan(c);
    const r = await q.get('SELECT * FROM rujukan WHERE id_pelaku = ? ORDER BY rowid DESC LIMIT 1', id);
    const n = await q.get('SELECT * FROM penilaian WHERE id_pelaku = ?', id);
    const v = await q.get('SELECT * FROM validasi WHERE id_pelaku = ? ORDER BY tanggal_validasi DESC LIMIT 1', id);
    const resmi = await q.get('SELECT * FROM daftar_resmi_principal WHERE id_rantai = ? AND lower(nama_badan_usaha) = lower(?)', p.id_rantai, p.nama_badan_usaha);
    const bayar = await q.all('SELECT periode, hari_telat, sisa_pinjaman_rp FROM riwayat_bayar WHERE id_pelaku = ? ORDER BY periode DESC LIMIT 2', id);
    const induk = p.induk_pelaku ? await q.get('SELECT nama_badan_usaha, lapisan FROM pelaku WHERE id_pelaku = ?', p.induk_pelaku) : null;
    const { tj } = await petaTanggungJawab();
    const t = tj(p, r?.nama_mantri_penanggung_jawab);
    /* riwayat petugas: rasio layaknya dibanding rekan sekelompok */
    let riwayatPetugas = null;
    if (r?.nama_mantri_penanggung_jawab) {
      const sekelompok = await q.all(`SELECT * FROM pelaku WHERE lapisan = ? AND ${p.lapisan === 'L3' ? 'unit_bri_terdekat = ?' : 'kantor_penanganan = ?'}`,
        p.lapisan, p.lapisan === 'L3' ? p.unit_bri_terdekat : p.kantor_penanganan);
      riwayatPetugas = (await hitungKinerja(sekelompok)).find(b => b.nama === r.nama_mantri_penanggung_jawab) || null;
    }
    const tengah = await nilaiTengah(p.id_rantai, p.lapisan, p.provinsi);
    await catatJejak(u, 'Lembar periksa', [id]);
    return {
      id, nama: p.nama_badan_usaha, jenis: IL[p.lapisan].kode, rantaiNama: c.nama, anchor: c.anchor, alamat: p.alamat,
      wilayah: p.kabupaten_kota, kecamatan: p.kecamatan,
      tanggungJawab: { pengerja: tanpaContoh(t.pengerja), pengawas: tanpaContoh(t.pengawas), pemutus: tanpaContoh(t.pemutus) },
      /* Data contoh (sumber_masuk kosong) mewakili daftar yang diserahkan anchor, sama seperti unggahan RM CB. */
      daftarAnchor: resmi ? { ada: true, sebagai: IL[resmi.lapisan]?.kode, sejak: resmi.berlaku_sejak, induk: tanpaContoh(resmi.induk) }
        : !p.sumber_masuk || p.sumber_masuk === 'daftar_anchor' ? { ada: true, sebagai: IL[p.lapisan]?.kode, sejak: p.dimasukkan || null }
        : { ada: false, asal: p.sumber_masuk === 'temuan_lapangan' ? 'temuan lapangan' : p.sumber_masuk === 'usulan_lapangan' ? 'usulan dari lapangan' : 'data contoh' },
      induk: induk ? { nama: induk.nama_badan_usaha, jenis: IL[induk.lapisan]?.kode } : null,
      kunjungan: { sudah: !!p.sudah_dikunjungi, tanggal: r?.tanggal_dikunjungi || null, petugas: tanpaContoh(r?.nama_mantri_penanggung_jawab),
        adaFoto: PERAN_LIHAT_FOTO.includes(u.peran) ? await adaFoto(id) : false, lokasi: p.lokasi || 'perkiraan' },
      pencocokan: v ? { hasil: v.diputuskan_oleh ? v.hasil_cocok : hasilCocok(v.skor_kemiripan_nama, a), klaim: v.klaim_pelaku,
        oleh: tanpaContoh(v.diputuskan_oleh), alasan: v.alasan_tidak_cocok } : null,
      telatBayar: bayar.map(b => ({ periode: b.periode, hari: b.hari_telat, kelompok: KELOMPOK_TELAT[kelompokTelat(b.hari_telat)].label, sisa: b.sisa_pinjaman_rp })),
      potensi: { nilai: p.nilai_pembelian_rp, asal: p.asal_nilai, klaim: p.nilai_klaim_rp, tengah,
        frekuensi: p.frekuensi_pembelian, oleh: tanpaContoh(p.diverifikasi_oleh), catatan: p.catatan_verifikasi },
      penilaian: n ? { layak: !!n.layak, alasan: n.alasan, oleh: tanpaContoh(n.oleh), waktu: n.waktu, status: n.status,
        pemutus: tanpaContoh(n.pemutus), catatan: n.catatan_pemutus, layakAwal: n.layak_awal === null ? null : !!n.layak_awal } : null,
      riwayatPetugas,
      bolehPutus: !!(await dalam(P)) && !!n, bolehVerifikasi: !!(await dalam(V)) && p.asal_nilai === 'klaim',
      alasanTidakLayak: ALASAN_TIDAK_LAYAK,
    };
  };

  fn.putusPenilaian = async (u, id, aksi, isi = {}) => {
    const P = lingkupPemutus(u);
    if (!P) throw new Error(`${NAMA_PERAN[u.peran]} tidak memutus penilaian layak`);
    if (!(await q.get(`SELECT 1 x FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${P.sql})`, id, ...P.params)))
      throw new Error('Usaha ini di luar yang Anda putus');
    const n = await q.get('SELECT * FROM penilaian WHERE id_pelaku = ?', id);
    if (!n) throw new Error('Usaha ini belum dinilai petugas');
    const kini = new Date().toISOString(), catatan = teks(isi.catatan, 300);
    if (aksi === 'sahkan') {
      await q.run(`UPDATE penilaian SET status = 'disahkan', pemutus = ?, waktu_putus = ?, catatan_pemutus = ? WHERE id_pelaku = ?`,
        u.nama, kini, catatan || null, id);
    } else if (aksi === 'cek_ulang') {
      if (catatan.length < 10) throw new Error('Tuliskan yang perlu dicek ulang, minimal satu kalimat pendek');
      await q.run(`UPDATE penilaian SET status = 'cek_ulang', pemutus = ?, waktu_putus = ?, catatan_pemutus = ? WHERE id_pelaku = ?`,
        u.nama, kini, catatan, id);
    } else if (aksi === 'ubah') {
      if (catatan.length < 10) throw new Error('Mengubah penilaian wajib disertai alasan');
      const layakBaru = n.layak ? 0 : 1;
      const alasan = layakBaru ? null : alasanSah(isi.alasan, ALASAN_TIDAK_LAYAK);
      await q.run(`UPDATE penilaian SET status = 'diubah', layak_awal = COALESCE(layak_awal, layak), layak = ?, alasan = ?, pemutus = ?,
        waktu_putus = ?, catatan_pemutus = ? WHERE id_pelaku = ?`, layakBaru, alasan, u.nama, kini, catatan, id);
    } else throw new Error('Pilih: sahkan, minta cek ulang, atau ubah penilaian');
    await catatJejak(u, 'Pemeriksaan · putus penilaian', [id]);
    return { id, aksi };
  };

  fn.verifikasiPotensi = async (u, id, nilai, catatan) => {
    const V = lingkupVerifikasi(u);
    if (!V) throw new Error(`${NAMA_PERAN[u.peran]} tidak memverifikasi potensi`);
    const p = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${V.sql})`, id, ...V.params);
    if (!p) throw new Error('Usaha ini di luar yang Anda verifikasi');
    if (p.asal_nilai !== 'klaim') throw new Error('Nilai potensi usaha ini sudah bukan klaim');
    const n = angkaBoleh(nilai, 0, 1e13, 'Nilai terverifikasi');
    if (n === null) throw new Error('Isi nilai belanja per bulan yang terverifikasi');
    if (teks(catatan, 300).length < 10) throw new Error('Tuliskan dasar verifikasinya, minimal satu kalimat pendek');
    await q.run(`UPDATE pelaku SET nilai_pembelian_rp = ?, asal_nilai = 'terverifikasi', diverifikasi_oleh = ?, diverifikasi = ?,
      catatan_verifikasi = ? WHERE id_pelaku = ?`, n, u.nama, new Date().toISOString(), teks(catatan, 300), id);
    await catatJejak(u, 'Pemeriksaan · verifikasi potensi', [id]);
    return { id, nilai: n };
  };

  /* ---------- Akun petugas: nonaktif, masa berlaku, mutasi (mentoring 17 Nov 2026) ---------- */
  function lingkupAkun(u) {
    if (u.peran === 'ADMIN') return { sql: `SELECT id_pengguna FROM pengguna WHERE peran <> 'ADMIN'`, params: [] };
    if (u.peran === 'CABANG') return { sql: `SELECT id_pengguna FROM pengguna WHERE peran IN ('MANTRI','KEPALA_UNIT','RM_CABANG')
        AND (lingkup_cabang = ? OR lingkup_unit IN (SELECT nama_unit FROM unit_bri WHERE kantor_cabang = ?))`, params: [u.lingkup_cabang, u.lingkup_cabang] };
    return null;
  }
  fn.daftarAkun = async (u) => {
    const L = lingkupAkun(u);
    if (!L) throw new Error('Akun petugas dikelola Admin atau Pimpinan Cabang');
    const a = await atur();
    const rows = await q.all(`SELECT * FROM pengguna WHERE id_pengguna IN (${L.sql}) ORDER BY aktif DESC, peran, nama`, ...L.params);
    const kini = tanggalWIB();
    const akun = rows.map(p => {
      const sisa = p.berlaku_sampai ? selisihHari(kini, p.berlaku_sampai) : null;
      const status = !p.aktif ? 'nonaktif' : sisa !== null && sisa < 0 ? 'habis' : sisa !== null && sisa <= 14 ? 'akan habis' : 'aktif';
      return { id: p.id_pengguna, nama: tanpaContoh(p.nama), peran: p.peran, namaPeran: NAMA_PERAN[p.peran], jabatan: p.jabatan,
        unit: p.lingkup_unit, cabang: p.lingkup_cabang, status, berlakuSampai: p.berlaku_sampai, sisaHari: sisa,
        terakhirMasuk: p.terakhir_masuk, alasanNonaktif: p.alasan_nonaktif };
    });
    const units = u.peran === 'ADMIN' ? await q.all('SELECT nama_unit, kantor_cabang FROM unit_bri ORDER BY nama_unit')
      : await q.all('SELECT nama_unit, kantor_cabang FROM unit_bri WHERE kantor_cabang = ? ORDER BY nama_unit', u.lingkup_cabang);
    const hitung = (s) => akun.filter(x => x.status === s).length;
    return {
      akun, units, masaBerlaku: a.masa_berlaku_akun,
      insight: hitung('habis') + hitung('akan habis')
        ? `${hitung('akan habis')} akun akan habis dalam 14 hari${hitung('habis') ? ` dan ${hitung('habis')} sudah habis` : ''}. Perpanjang bila petugasnya masih bertugas.`
        : 'Semua akun aktif masih berlaku lebih dari 14 hari.',
      angka: [
        { nama: 'Akun aktif', nilai: hitung('aktif') + hitung('akan habis'), satuan: 'petugas' },
        { nama: 'Akan habis', nilai: hitung('akan habis'), satuan: 'dalam 14 hari', nada: 'perhatian' },
        { nama: 'Nonaktif atau habis', nilai: hitung('nonaktif') + hitung('habis'), satuan: 'tidak bisa masuk' },
      ],
    };
  };
  /* Tugas yang belum didatangi dikembalikan ke unit atau cabang, supaya tidak menggantung. */
  async function kembalikanTugas(nama) {
    const r = await q.run(`UPDATE rujukan SET nama_mantri_penanggung_jawab = NULL WHERE nama_mantri_penanggung_jawab = ?
      AND id_pelaku IN (SELECT id_pelaku FROM pelaku WHERE sudah_dikunjungi = 0)`, nama);
    return r.changes;
  }
  fn.ubahAkun = async (u, id, aksi, isi = {}) => {
    const L = lingkupAkun(u);
    if (!L) throw new Error('Akun petugas dikelola Admin atau Pimpinan Cabang');
    const p = await q.get(`SELECT * FROM pengguna WHERE id_pengguna = ? AND id_pengguna IN (${L.sql})`, id, ...L.params);
    if (!p) throw new Error('Akun ini di luar yang bisa Anda kelola');
    if (p.id_pengguna === u.id_pengguna) throw new Error('Akun sendiri tidak bisa diubah dari sini');
    const a = await atur();
    let hasil = { id, aksi };
    if (aksi === 'nonaktif') {
      const alasan = teks(isi.alasan, 120);
      if (!alasan) throw new Error('Tuliskan alasannya, misalnya pindah tugas atau berhenti');
      await q.run('UPDATE pengguna SET aktif = 0, alasan_nonaktif = ? WHERE id_pengguna = ?', alasan, id);
      await q.run('DELETE FROM sesi WHERE id_pengguna = ?', id);
      hasil.tugasDikembalikan = await kembalikanTugas(p.nama);
    } else if (aksi === 'aktifkan' || aksi === 'perpanjang') {
      const berlaku = tambahHari(a.masa_berlaku_akun || 90);
      await q.run('UPDATE pengguna SET aktif = 1, alasan_nonaktif = NULL, berlaku_sampai = ? WHERE id_pengguna = ?', berlaku, id);
      hasil.berlakuSampai = berlaku;
    } else if (aksi === 'mutasi') {
      const unit = await q.get('SELECT * FROM unit_bri WHERE nama_unit = ?', isi.unit);
      if (!unit) throw new Error('Pilih unit tujuannya');
      if (u.peran === 'CABANG' && unit.kantor_cabang !== u.lingkup_cabang) throw new Error('Mutasi ke luar cabang dilakukan Admin');
      if (!['MANTRI', 'KEPALA_UNIT'].includes(p.peran)) throw new Error('Mutasi antarunit hanya untuk Mantri dan Kepala Unit');
      if (unit.nama_unit === p.lingkup_unit) throw new Error('Petugas ini sudah di unit itu');
      hasil.tugasDikembalikan = await kembalikanTugas(p.nama);
      await q.run('UPDATE pengguna SET lingkup_unit = ?, jabatan = ? WHERE id_pengguna = ?', unit.nama_unit, `${NAMA_PERAN[p.peran]} ${unit.nama_unit}`, id);
      await q.run('DELETE FROM sesi WHERE id_pengguna = ?', id);
    } else throw new Error('Pilih: nonaktifkan, aktifkan, perpanjang, atau mutasi');
    await catatJejak(u, `Akun · ${aksi} ${tanpaContoh(p.nama)}`, []);
    return hasil;
  };

  /* ---------- Wilayah kerja: satu kecamatan, satu unit ---------- */
  fn.wilayahKerja = async (u) => {
    if (!['ADMIN', 'RO'].includes(u.peran)) throw new Error('Wilayah kerja diatur Admin');
    const rows = await q.all(`SELECT w.kabupaten_kota, w.kecamatan, w.nama_unit, un.kantor_cabang,
        (SELECT COUNT(*) FROM pelaku p WHERE p.kabupaten_kota = w.kabupaten_kota AND IFNULL(p.kecamatan,'') = w.kecamatan AND p.lapisan <> 'L0') calon
      FROM wilayah_kerja w JOIN unit_bri un ON un.nama_unit = w.nama_unit ORDER BY un.kantor_cabang, w.nama_unit, w.kabupaten_kota, w.kecamatan`);
    const units = await q.all('SELECT nama_unit, kantor_cabang, kabupaten_kota FROM unit_bri ORDER BY kantor_cabang, nama_unit');
    return { wilayah: rows, units };
  };
  fn.pindahWilayah = async (u, kabupaten, kecamatan, unitBaru) => {
    if (u.peran !== 'ADMIN') throw new Error('Wilayah kerja diatur Admin');
    const w = await q.get('SELECT * FROM wilayah_kerja WHERE kabupaten_kota = ? AND kecamatan = ?', kabupaten, kecamatan || '');
    if (!w) throw new Error('Wilayah ini tidak dikenal');
    const unit = await q.get('SELECT * FROM unit_bri WHERE nama_unit = ?', unitBaru);
    if (!unit) throw new Error('Pilih unit tujuannya');
    if (unit.nama_unit === w.nama_unit) throw new Error('Wilayah ini sudah milik unit itu');
    const syarat = `kabupaten_kota = ? AND IFNULL(kecamatan,'') = ? AND lapisan <> 'L0'`;
    /* Tugas usaha paling bawah yang belum didatangi kembali ke unit baru tanpa petugas. */
    await q.run(`UPDATE rujukan SET nama_mantri_penanggung_jawab = NULL, unit_penerima = ? WHERE id_pelaku IN
      (SELECT id_pelaku FROM pelaku WHERE ${syarat} AND lapisan = 'L3' AND sudah_dikunjungi = 0)`, unit.nama_unit, kabupaten, kecamatan || '');
    const r = await q.run(`UPDATE pelaku SET unit_bri_terdekat = ?, kantor_penanganan = CASE lapisan WHEN 'L3' THEN ? WHEN 'L2' THEN ? ELSE kantor_penanganan END
      WHERE ${syarat}`, unit.nama_unit, unit.nama_unit, unit.kantor_cabang, kabupaten, kecamatan || '');
    await q.run('UPDATE wilayah_kerja SET nama_unit = ?, diubah = ?, diubah_oleh = ? WHERE kabupaten_kota = ? AND kecamatan = ?',
      unit.nama_unit, new Date().toISOString(), u.nama, kabupaten, kecamatan || '');
    await catatJejak(u, `Wilayah kerja · ${kecamatan || kabupaten} ke ${unit.nama_unit}`, []);
    return { dipindah: r.changes, unit: unit.nama_unit };
  };

  /* ---------- Unggah riwayat telat bayar (pengelola risiko) ----------
     JARI tidak tersambung ke sistem inti, jadi data telat bayar masuk lewat berkas berkala. */
  fn.unggahTelatBayar = async (u, periode, baris, simpan = false) => {
    if (!['RISK', 'ADMIN'].includes(u.peran)) throw new Error('Riwayat telat bayar diunggah pengelola risiko');
    if (!/^\d{4}-\d{2}$/.test(String(periode))) throw new Error('Pilih periodenya (bulan dan tahun)');
    if (!Array.isArray(baris) || !baris.length) throw new Error('Berkasnya kosong');
    if (baris.length > 2000) throw new Error('Paling banyak 2.000 baris sekali unggah');
    const semua = await q.all(`SELECT id_pelaku, nama_badan_usaha, kabupaten_kota FROM pelaku WHERE lapisan <> 'L0'`);
    const kab = (s) => kunciNama(s).replace(/^(kabupaten|kab) /, '');
    const indeks = new Map(semua.map(p => [kunciNama(p.nama_badan_usaha) + '|' + kab(p.kabupaten_kota), p.id_pelaku]));
    const cocok = [], tidak = [];
    baris.forEach((b, i) => {
      try {
        const id = indeks.get(kunciNama(b.nama) + '|' + kab(b.kabupaten_kota));
        if (!id) throw new Error('usaha tidak ditemukan (cek nama dan kabupaten)');
        const hari = angkaBoleh(b.hari_telat, 0, 3650, 'Hari telat');
        if (hari === null) throw new Error('kolom hari_telat kosong');
        cocok.push({ id, hari, sisa: angkaBoleh(b.sisa_pinjaman, 0, 1e13, 'Sisa pinjaman') });
      } catch (e) { tidak.push({ no: i + 2, nama: teks(b.nama) || '—', alasan: e.message }); }
    });
    if (simpan && cocok.length) {
      const kini = new Date().toISOString();
      await q.batch(cocok.map(c => [`INSERT OR REPLACE INTO riwayat_bayar (id_pelaku, periode, hari_telat, sisa_pinjaman_rp, diunggah, diunggah_oleh)
        VALUES (?,?,?,?,?,?)`, [c.id, periode, c.hari, c.sisa, kini, u.nama]]));
      await catatJejak(u, 'Risiko · unggah telat bayar', cocok.map(c => c.id));
    }
    return { periode, cocok: cocok.length, telat: cocok.filter(c => c.hari > 0).length, tidak: tidak.slice(0, 100), jumlahTidak: tidak.length,
      simpan: !!simpan && cocok.length > 0 };
  };

  /* ---------- Resume per sudut pandang (usul Pak Teguh) ----------
     Empat baris yang sama untuk semua peran, isinya mengikuti lingkup peran itu. */
  fn.resume = async (u) => {
    const a = await atur();
    const rows = await barisLingkup(u);
    const ids = rows.map(p => p.id_pelaku);
    const [kerja, nilai, peta] = await Promise.all([pengerjaUntuk(ids), penilaianUntuk(ids), petaTanggungJawab()]);
    const rp = rows.reduce((s, p) => s + (p.nilai_pembelian_rp || 0), 0);
    if (u.peran === 'PRINCIPAL') {
      const sudah = rows.filter(p => p.sudah_dikunjungi).length;
      const layak = rows.filter(p => nilai.get(p.id_pelaku)?.layak).length;
      return { judul: 'Resume jaringan Anda', baris: [
        { label: 'Jaringan terdata', nilai: `${angkaID(rows.length)} usaha`, ket: `belanja ${rupiahSingkat(rp)} per bulan` },
        { label: 'Sudah didatangi bank', nilai: `${angkaID(Math.round(pst(sudah, rows.length) || 0))}%`, ket: `${angkaID(sudah)} usaha` },
        { label: 'Dinilai layak dibiayai', nilai: `${angkaID(Math.round(pst(layak, sudah) || 0))}%`, ket: 'dari yang sudah didatangi' },
        { label: 'Belum didatangi', nilai: `${angkaID(rows.length - sudah)} usaha`, ket: 'masih bisa dijangkau' },
      ] };
    }
    /* Status calon nasabah (mentoring 4, 9 Des 2026): tiga kelompok tanpa irisan + potensi CASA dan
       pinjaman. Dipakai di Ringkasan Eksekutif, Rekap cabang, Rekap unit, dan Kunjungan. */
    const urus = await barisStatus(u);
    const st = ringkasStatus(urus, kerja, nilai, a);
    const lewat = urus.filter(p => golongkan(p, kerja.get(p.id_pelaku), a).lewat);
    const perPetugas = new Map();
    for (const p of lewat) { const m = kerja.get(p.id_pelaku).m; if (m) perPetugas.set(m, (perPetugas.get(m) || 0) + 1); }
    const paling = [...perPetugas.entries()].sort((x, y) => y[1] - x[1])[0];
    const menunggu = urus.filter(p => p.sudah_dikunjungi && nilai.get(p.id_pelaku)?.status === 'menunggu');
    const perPemutus = new Map();
    for (const p of menunggu) { const m = peta.tj(p).pemutus; perPemutus.set(m, (perPemutus.get(m) || 0) + 1); }
    const pemutus = [...perPemutus.entries()].sort((x, y) => y[1] - x[1]);
    /* Satu kalimat langkah berikutnya, urut dari yang paling mendesak. */
    const lapangan = ['MANTRI', 'RM_CABANG'].includes(u.peran);
    const langkah = !st.total ? (lapangan ? 'Belum ada calon nasabah yang ditugaskan ke Anda.' : 'Belum ada calon nasabah dalam lingkup Anda.')
      : lapangan ? (st.tugas.lewat ? `Langkah berikutnya: datangi dulu ${angkaID(st.tugas.lewat)} tugas Anda yang terlambat.`
        : st.tugas.n ? `Langkah berikutnya: datangi ${angkaID(st.tugas.n)} tugas Anda yang belum didatangi.` : 'Semua tugas Anda sudah didatangi.')
      : st.tanpa.n ? `Langkah berikutnya: tugaskan ${angkaID(st.tanpa.n)} calon nasabah yang belum ada petugasnya${st.tanpa.keUnit ? (u.peran === 'KEPALA_UNIT' ? ` (${angkaID(st.tanpa.keUnit)} di antaranya kios yang diserahkan cabang ke unit Anda)` : ` (${angkaID(st.tanpa.keUnit)} sudah di unit, menunggu Kepala Unit)`) : ''}.`
      : st.tugas.lewat ? `Langkah berikutnya: kejar ${angkaID(st.tugas.lewat)} kunjungan yang terlambat${paling ? `, terbanyak dipegang ${tanpaContoh(paling[0])}` : ''}.`
      : st.sudah.menunggu ? `Langkah berikutnya: ${angkaID(st.sudah.menunggu)} penilaian menunggu diputus.`
      : 'Semua calon nasabah sudah ada petugasnya dan tidak ada yang terlambat.';
    return { judul: 'Status calon nasabah', dataPer: tanggalWIB(), status: st, langkah,
      palingLewat: paling ? { nama: tanpaContoh(paling[0]), n: paling[1] } : null,
      pemutus: pemutus.slice(0, 2).map(([n, j]) => ({ nama: tanpaContoh(n), n: j })),
      /* Baris untuk dicetak: urutannya sama dengan yang tampil di layar. */
      baris: [
        { label: 'Calon nasabah', nilai: `${angkaID(st.total)} usaha`, ket: `potensi CASA ${rupiahSingkat(st.casa)} · pinjaman ${rupiahSingkat(st.pinjaman)}` },
        { label: 'Belum ada petugas', nilai: `${angkaID(st.tanpa.n)} usaha`, ket: `CASA ${rupiahSingkat(st.tanpa.casa)} · pinjaman ${rupiahSingkat(st.tanpa.pinjaman)}${st.tanpa.keUnit ? ` · ${angkaID(st.tanpa.keUnit)} sudah di unit` : ''}` },
        { label: 'Ada petugas, belum didatangi', nilai: `${angkaID(st.tugas.n)} usaha`, ket: `CASA ${rupiahSingkat(st.tugas.casa)} · pinjaman ${rupiahSingkat(st.tugas.pinjaman)} · ${angkaID(st.tugas.lewat)} di antaranya terlambat` },
        { label: 'Sudah didatangi', nilai: `${angkaID(st.sudah.n)} usaha`, ket: `CASA ${rupiahSingkat(st.sudah.casa)} · pinjaman ${rupiahSingkat(st.sudah.pinjaman)} · ${angkaID(st.sudah.menunggu)} menunggu putusan` },
      ] };
  };

  /* ---------- Halaman direksi ----------
     Satu halaman untuk pimpinan puncak: semua rantai sekaligus, tanpa daftar nama di permukaan.
     Empat pertanyaan, empat bagian: seberapa besar pekerjaannya (angka), berapa yang benar-benar
     jadi nasabah (corong), rantai mana yang diam (per rantai), daerah mana yang tertinggal (per
     kabupaten), ditambah peta sebarannya. Dua tahap terakhir corong (rekening dan debitur) sengaja
     dibiarkan kosong: datanya ada di sistem bank dan belum ada izin aksesnya. */
  fn.direksi = async (u) => {
    if (!PERAN_DIREKSI.includes(u.peran)) throw new Error(`${NAMA_PERAN[u.peran] || u.peran} tidak berhak membuka Ringkasan Eksekutif`);
    const tingkat = wajib(u, 'A');
    const a = await atur();
    const semua = await daftarRantaiPeran(u);
    const ids = semua.map(c => c.id_rantai);
    const D = lingkupPeran(u);
    const syarat = `id_pelaku IN (${D.sql}) AND id_rantai IN (${ids.map(() => '?').join(',')})`;
    const prm = [...D.params, ...ids];

    const mentah = await q.all(`SELECT * FROM pelaku WHERE ${syarat}`, ...prm);
    /* Skor dihitung per rantai: kios pupuk tidak diadu dengan toko bangunan. */
    const kelompok = new Map(ids.map(id => [id, []]));
    for (const p of mentah) if (p.lapisan !== 'L0') kelompok.get(p.id_rantai)?.push(p);
    const rows = [];
    for (const d of kelompok.values()) rows.push(...hitungSkor(d, a));

    const cocok = new Set((await q.all(`SELECT id_pelaku, MAX(skor_kemiripan_nama) s,
        MAX(CASE WHEN diputuskan_oleh IS NOT NULL AND hasil_cocok = 'cocok' THEN 1 ELSE 0 END) sah
      FROM validasi WHERE id_pelaku IN (SELECT id_pelaku FROM pelaku WHERE ${syarat})
      GROUP BY id_pelaku`, ...prm))
      .filter(v => v.s >= a.ambang_cocok || v.sah).map(v => v.id_pelaku));

    /* Terlambat dikunjungi: sudah diterima kantor yang menangani, belum didatangi, dan umurnya
       melewati tenggat kunjungan di tabel pengaturan (usulan tim, belum dikalibrasi). */
    const lewat = new Set((await q.all(`SELECT DISTINCT id_pelaku FROM rujukan
      WHERE id_pelaku IN (SELECT id_pelaku FROM pelaku WHERE ${syarat} AND sudah_dikunjungi = 0)
        AND ${SQL_LEWAT}`, ...prm, a.tenggat_kunjungan))
      .map(x => x.id_pelaku));

    const sudah = rows.filter(p => p.sudah_dikunjungi);
    const utama = rows.filter(p => p.skor !== null && p.skor >= a.prioritas_hijau);
    /* Laju kunjungan (riset desain 17 Nov 2026): kartu angka butuh pembanding. Belum ada target
       resmi, jadi pembandingnya pekan sebelumnya. Dihitung dari tanggal kunjungan di rujukan. */
    const laju = await q.get(`SELECT
        SUM(CASE WHEN julianday(date('now')) - julianday(tanggal_dikunjungi) < 7 THEN 1 ELSE 0 END) kini,
        SUM(CASE WHEN julianday(date('now')) - julianday(tanggal_dikunjungi) >= 7
                  AND julianday(date('now')) - julianday(tanggal_dikunjungi) < 14 THEN 1 ELSE 0 END) lalu
      FROM rujukan WHERE tanggal_dikunjungi IS NOT NULL
        AND id_pelaku IN (SELECT id_pelaku FROM pelaku WHERE ${syarat} AND lapisan <> 'L0')`, ...prm);
    const kini = laju?.kini ?? 0, lalu = laju?.lalu ?? 0;
    /* Siapa mengerjakan dan rupiah potensi (mentoring 17 Nov 2026). Potensi = nilai belanja ke anchor per
       bulan yang terverifikasi; klaim lapangan yang belum diverifikasi dijumlah terpisah. */
    const kerja = await pengerjaUntuk(rows.map(p => p.id_pelaku));
    const nilai = await penilaianUntuk(rows.map(p => p.id_pelaku));
    const tanpaPetugas = rows.filter(p => !adaPetugas(p, kerja.get(p.id_pelaku)));
    const rpDari = (d) => d.reduce((s, p) => s + (p.nilai_pembelian_rp || 0), 0);
    const potensi = { total: rpDari(rows), belum: rpDari(rows.filter(p => !p.sudah_dikunjungi)), tanpaPetugas: rpDari(tanpaPetugas),
      klaim: rows.filter(p => p.asal_nilai === 'klaim').reduce((s, p) => s + (p.nilai_klaim_rp || 0), 0),
      jumlahKlaim: rows.filter(p => p.asal_nilai === 'klaim').length };

    const perRantai = semua.map(c => {
      const d = rows.filter(p => p.id_rantai === c.id_rantai);
      const k = d.filter(p => p.sudah_dikunjungi).length;
      return {
        id: c.id_rantai, nama: c.nama, sektor: c.sektor, anchor: c.anchor,
        status_data: c.status_data, label_status: LABEL_STATUS_DATA[c.status_data],
        terpetakan: d.length, didatangi: k, belum: d.length - k, porsi_belum: pst(d.length - k, d.length),
        rp: rpDari(d), rpBelum: rpDari(d.filter(p => !p.sudah_dikunjungi)),
        lewat: d.filter(p => lewat.has(p.id_pelaku)).length,
        utama: d.filter(p => p.skor !== null && p.skor >= a.prioritas_hijau).length,
        provinsi: new Set(d.map(p => p.provinsi)).size,
      };
    });

    const daerahMap = new Map();
    for (const p of rows) {
      const kunci = p.kabupaten_kota + '|' + p.provinsi;
      const m = daerahMap.get(kunci) || { kabupaten: p.kabupaten_kota, provinsi: p.provinsi, n: 0, k: 0, lewat: 0, rantai: new Set(), rpBelum: 0 };
      m.n++; if (p.sudah_dikunjungi) m.k++; else m.rpBelum += p.nilai_pembelian_rp || 0;
      if (lewat.has(p.id_pelaku)) m.lewat++; m.rantai.add(p.id_rantai);
      daerahMap.set(kunci, m);
    }
    /* Daerah dengan kurang dari delapan calon nasabah tidak diperingkat: satu atau dua
       pelaku belum didatangi sudah cukup membuatnya tampak paling buruk. */
    const perDaerah = [...daerahMap.values()]
      .map(m => ({ kabupaten: m.kabupaten, provinsi: m.provinsi, terpetakan: m.n, didatangi: m.k,
                   belum: m.n - m.k, porsi_belum: pst(m.n - m.k, m.n), lewat: m.lewat, rantai: m.rantai.size, rpBelum: m.rpBelum }))
      .filter(m => m.terpetakan >= 8)
      .sort((x, y) => y.porsi_belum - x.porsi_belum || y.belum - x.belum);

    const jumlahProvinsi = new Set(rows.map(p => p.provinsi)).size;
    const terburukR = [...perRantai].filter(r => r.terpetakan).sort((x, y) => y.porsi_belum - x.porsi_belum)[0];
    const terburukD = perDaerah[0];
    const penuh = tingkat === 'penuh';
    if (penuh) await catatJejak(u, 'Ringkasan Eksekutif', rows.map(p => p.id_pelaku));

    return {
      tingkat,
      /* Dua kalimat pendek (masukan Rafi 16 Nov): angka rinciannya sudah ada di kotak di bawahnya,
         jadi kalimat ini cukup menyebut porsi yang belum dan siapa yang paling tertinggal. */
      insight: rows.length === 0 ? 'Belum ada calon nasabah dalam lingkup peran Anda.'
        : `${Math.round(pst(rows.length - sudah.length, rows.length))}% calon nasabah belum pernah didatangi.`
          + (terburukR ? ` Paling tertinggal: ${terburukR.nama}` : '')
          + (terburukR && terburukD ? ` dan ${terburukD.kabupaten.replace(/^Kabupaten /, 'Kab. ')}.` : terburukR ? '.' : '')
          + ` Pekan ini ${angkaID(kini)} didatangi (pekan sebelumnya ${angkaID(lalu)}).`,
      /* Kartu angka diganti blok Status calon nasabah (mentoring 4, 9 Des 2026): tiga kelompok tanpa
         irisan dengan potensi CASA dan pinjaman dalam miliar. Laju kunjungan pindah ke kalimat ini. */
      laju: { kini, lalu },
      angka: [],
      potensi,
      layakDidahulukan: utama.length,
      /* Tanggal yang dibaca pengguna memakai WIB, bukan UTC (jam 00.00–07.00 WIB masih tanggal kemarin di UTC). */
      dataPer: new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10),
      /* Tahapan berhenti di penilaian layak (keputusan Rafi 18 Nov 2026): JARI di luar sistem inti, jadi
         rekening dan kredit tidak ditampilkan. Semua tahap diisi dari laporan petugas. */
      corong: [
        { tahap: 'Terdata', nilai: rows.length, keadaan: 'contoh' },
        { tahap: 'Ditugaskan ke petugas', nilai: rows.length - tanpaPetugas.length, keadaan: 'contoh' },
        { tahap: 'Sudah didatangi', nilai: sudah.length, keadaan: 'contoh' },
        { tahap: 'Terbukti jaringan anchor', nilai: sudah.filter(p => cocok.has(p.id_pelaku)).length, keadaan: 'contoh' },
        { tahap: 'Dinilai layak', nilai: sudah.filter(p => nilai.get(p.id_pelaku)?.layak).length, keadaan: 'contoh' },
      ],
      perRantai, perDaerah: perDaerah.slice(0, 8), jumlahDaerah: perDaerah.length,
      tenggat: a.tenggat_kunjungan,
      titik: [...mentah.filter(p => p.lapisan === 'L0'), ...rows].filter(p => p.lat).map(p => ({
        ...(penuh ? { id: p.id_pelaku, nama: p.nama_badan_usaha } : {}),
        rantai: p.id_rantai, lapisan: p.lapisan, lat: p.lat, lng: p.lng,
        sudah: !!p.sudah_dikunjungi, lewat: lewat.has(p.id_pelaku),
        wilayah: p.kabupaten_kota, provinsi: p.provinsi, rp: p.lapisan === 'L0' ? 0 : p.nilai_pembelian_rp || 0,
      })),
    };
  };

  /* ---------- Layar 0 · Ringkasan ---------- */
  fn.ringkasan = async (u) => {
    const a = await atur();
    const { rantai, IL, L } = await konteks(u);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n, SUM(volume_pembelian_ton) ton, SUM(sudah_dikunjungi) kunjung
      FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);
    /* Seberapa jauh tiap tingkat jaringan sudah dilayani (arahan Mas Dio 17 Nov 2026): jumlah saja,
       juga untuk perwakilan anchor, tanpa nama dan tanpa status per usaha. */
    const layakPer = await q.all(`SELECT p.lapisan, COUNT(*) n FROM penilaian n JOIN pelaku p ON p.id_pelaku = n.id_pelaku
      WHERE n.layak = 1 AND p.id_pelaku IN (${L.sql}) GROUP BY p.lapisan`, ...L.params);
    const perLapisan = LAPISAN.map(l => {
      const h = hitung.find(x => x.lapisan === l);
      return {
        lapisan: l, ...IL[l], jumlah: h?.n ?? 0,
        volume_ton: h?.ton ?? null, dikunjungi: h?.kunjung ?? 0,
        layak: layakPer.find(x => x.lapisan === l)?.n ?? 0,
        porsiDidatangi: l === 'L0' ? null : pst(h?.kunjung ?? 0, h?.n ?? 0),
      };
    });
    const total = perLapisan.reduce((s, x) => s + x.jumlah, 0);
    const belumDikunjungi = perLapisan.reduce((s, x) => s + (x.jumlah - x.dikunjungi), 0);

    const rows = hitungSkor(await q.all(
      `SELECT * FROM pelaku WHERE id_pelaku IN (${L.sql}) AND lapisan <> 'L0'`, ...L.params), a);
    const utama = rows.filter(p => p.skor !== null && p.skor >= a.prioritas_hijau).length;

    const cakupan = pst(total, rantai.pelaku_didaftarkan);
    const v = await q.all(`SELECT skor_kemiripan_nama FROM validasi WHERE id_pelaku IN (${L.sql})`, ...L.params);
    const cocok = v.filter(x => hasilCocok(x.skor_kemiripan_nama, a) === 'cocok').length;
    const porsiCocok = v.length ? pst(cocok, v.length) : null;

    const lampuModul = [
      { modul: 'A', nama: 'Peta ekosistem', akses: bisa(u, 'A'), nilai: cakupan, satuan: '% sudah terdata',
        lampu: lampu(cakupan, a.cakupan_hijau, a.cakupan_kuning), keadaan: 'contoh' },
      { modul: 'B', nama: 'Prioritas', akses: bisa(u, 'B'), nilai: utama, satuan: 'layak didahulukan',
        lampu: utama ? 'hijau' : 'kuning', keadaan: 'contoh' },
      { modul: 'C', nama: 'Validasi', akses: bisa(u, 'C'), nilai: porsiCocok, satuan: '% cocok',
        lampu: lampu(porsiCocok, 80, 60), keadaan: 'contoh' },
      { modul: 'D', nama: 'Kebocoran', akses: bisa(u, 'D'), nilai: null, satuan: 'porsi kanal BRI', lampu: 'tunggu', keadaan: 'tunggu' },
      { modul: 'E', nama: 'Risiko', akses: bisa(u, 'E'), nilai: null, satuan: 'indeks berantai', lampu: 'tunggu', keadaan: 'tunggu' },
    ].filter(x => x.akses !== 'tidak');

    /* Satu kalimat kesimpulan di atas layar (arahan coach 16 Nov: dashboard yang
       sedikit tapi memberi gambaran). Daerah tertinggal dihitung dari porsi yang
       belum didatangi, bukan dari jumlah mentahnya, supaya daerah kecil tidak kalah. */
    const perWilayah = await q.all(`SELECT kabupaten_kota w, COUNT(*) n, SUM(sudah_dikunjungi) k
      FROM pelaku WHERE id_pelaku IN (${L.sql}) AND lapisan <> 'L0'
      GROUP BY kabupaten_kota HAVING n >= 3`, ...L.params);
    const tertinggal = perWilayah
      .map(x => ({ ...x, porsi: pst(x.n - (x.k || 0), x.n) }))
      .sort((x, y) => y.porsi - x.porsi)[0];

    /* Anchor tidak dihitung sebagai calon nasabah: dia sudah jadi nasabah korporasi. */
    const calon = total - perLapisan[0].jumlah;
    const belumCalon = belumDikunjungi - (perLapisan[0].jumlah - perLapisan[0].dikunjungi);

    return {
      rantai: { id: rantai.id_rantai, nama: rantai.nama, anchor: rantai.anchor,
                status_data: rantai.status_data, label_status: LABEL_STATUS_DATA[rantai.status_data],
                sumber: rantai.sumber_data, catatan: rantai.catatan },
      insight: calon === 0
        ? `Rantai ${rantai.nama} baru berisi anchornya. ${LABEL_STATUS_DATA[rantai.status_data]}: ${rantai.sumber_data}.`
        : `${Math.round(pst(belumCalon, calon))}% calon nasabah belum didatangi.`
          + (tertinggal ? ` Paling tertinggal: ${tertinggal.w.replace('Kabupaten ', 'Kab. ')}.` : ''),
      angka: [
        { nama: 'Calon nasabah', nilai: calon, satuan: cakupan === null ? 'terdata' : `dari ${rantai.pelaku_didaftarkan} menurut anchor` },
        { nama: 'Layak didahulukan', nilai: utama, satuan: 'belanja besar dan rutin' },
        { nama: 'Belum didatangi', nilai: belumCalon, satuan: 'calon nasabah', nada: 'perhatian' },
      ],
      perLapisan, kedalaman: perLapisan.filter(x => x.jumlah > 0).length,
      totalPelaku: total, belumDikunjungi, prospekUtama: utama,
      didaftarkan: rantai.pelaku_didaftarkan, cakupan, lampuModul,
      volumeTotal: rows.reduce((s, p) => s + (p.volume_pembelian_ton || 0), 0),
      indikator: (await indikator()).slice(0, 3),
      pita: await pita({ rantai: 'contoh', mutu_prospek: 'contoh', validasi: 'contoh', kebocoran: 'tunggu', indikator: 'contoh' }, L),
    };
  };

  /* ---------- Layar A · Peta Ekosistem ---------- */
  fn.peta = async (u) => {
    const tingkat = wajib(u, 'A');
    const a = await atur();
    const { rantai, IL, L } = await konteks(u);
    const semua = await q.all(`SELECT * FROM pelaku WHERE id_pelaku IN (${L.sql}) ORDER BY lapisan, nama_badan_usaha`, ...L.params);
    const rows = hitungSkor(semua, a);
    if (tingkat === 'penuh') await catatJejak(u, 'A · Peta Ekosistem', rows.map(p => p.id_pelaku));

    /* Perwakilan anchor melihat nama jaringannya sendiri, tetapi TIDAK melihat urutan prioritas
       dan status kunjungan BRI per usaha (audit putaran 2: dulu bocor lewat peta, padahal
       Prioritas sengaja menyembunyikannya). Jumlah per kabupaten tetap boleh (keputusan Rafi). */
    const anchor = u.peran === 'PRINCIPAL';
    const titik = rows.filter(p => p.lat).map(p => ({
      ...(tingkat === 'penuh' ? { id: p.id_pelaku, nama: p.nama_badan_usaha, ...(anchor ? {} : { skor: p.skor }) } : {}),
      rantai: p.id_rantai, lapisan: p.lapisan, wilayah: p.kabupaten_kota, provinsi: p.provinsi,
      lat: p.lat, lng: p.lng, ...(anchor ? {} : { sudah: !!p.sudah_dikunjungi }),
    }));

    const perLapisan = LAPISAN.map(l => ({
      lapisan: l, ...IL[l], jumlah: rows.filter(p => p.lapisan === l).length,
    }));
    const l1 = perLapisan[1].jumlah, l2 = perLapisan[2].jumlah, l3 = perLapisan[3].jumlah;
    const cakupan = pst(rows.length, rantai.pelaku_didaftarkan);
    const segar = rows.length ? Math.round(rows.reduce((s, p) => s + selisihHari(p.tanggal_pembaruan_data), 0) / rows.length) : null;
    const perWilayah = Object.entries(rows.reduce((m, p) => {
      const w = m[p.kabupaten_kota] ||= { jumlah: 0, sudah: 0 };
      w.jumlah++; if (p.sudah_dikunjungi) w.sudah++;
      return m;
    }, {})).map(([wilayah, w]) => ({ wilayah, ...w })).sort((x, y) => y.jumlah - x.jumlah);

    const kedalaman = perLapisan.filter(x => x.jumlah > 0).length;
    return {
      tingkat, titik, perLapisan, perWilayah,
      rantai: { id: rantai.id_rantai, nama: rantai.nama, anchor: rantai.anchor,
                status_data: rantai.status_data, label_status: LABEL_STATUS_DATA[rantai.status_data],
                sumber: rantai.sumber_data },
      insight: rows.length <= 1
        ? `Rantai ${rantai.nama} baru berisi anchornya. ${LABEL_STATUS_DATA[rantai.status_data]}: ${rantai.sumber_data}.`
        /* Dihitung tanpa anchor secara langsung, bukan "dikurangi satu": anchor sering ada di
           luar lingkup peran (Mantri, Kepala Unit, kantor wilayah), sehingga pengurangan itu salah. */
        : `${rows.filter(p => p.lapisan !== 'L0').length} calon nasabah di ${perWilayah.length} kabupaten. `
          /* Lingkup unit kerja sering tidak memuat distributor sama sekali (distributor digarap
             kantor wilayah), jadi rasio per distributor hanya ditulis bila ada distributornya. */
          + (l1 > 0 && l2 + l3 > 0
              ? `Satu ${IL.L1.kode.toLowerCase()} rata-rata memasok sekitar ${Math.round((l2 + l3) / l1)} usaha.`
              : l1 === 0
                ? `${IL.L1.kode} tidak termasuk wilayah Anda; yang tampil ${IL.L2.kode.toLowerCase()} dan ${IL.L3.kode.toLowerCase()}.`
                : `Lapisan ${rantai.nama_l2.toLowerCase()} belum punya daftar: ${rantai.sumber_data}.`),
      pohon: tingkat === 'penuh'
        ? rows.map(p => ({ id: p.id_pelaku, induk: p.induk_pelaku, lapisan: p.lapisan,
            nama: p.nama_badan_usaha, wilayah: p.kabupaten_kota, ...(anchor ? {} : { skor: p.skor }) }))
        : null,
      metrik: [
        { nama: 'Sudah terdata', nilai: cakupan, satuan: '%', lampu: lampu(cakupan, a.cakupan_hijau, a.cakupan_kuning),
          catatan: `${rows.length} dari ${rantai.pelaku_didaftarkan ?? '—'} menurut anchor` },
        { nama: 'Kedalaman rantai', nilai: kedalaman, satuan: 'lapisan',
          lampu: lampu(kedalaman, 4, 3), catatan: `anchor sampai ${IL.L3.kode.toLowerCase()}` },
        { nama: 'Kesegaran data', nilai: segar, satuan: 'hari',
          lampu: lampu(segar, a.kesegaran_hijau, a.kesegaran_kuning, 'turun'), catatan: 'rata-rata hari sejak pembaruan' },
      ],
      pita: await pita({ identitas: tingkat === 'penuh' ? 'contoh' : 'agregat', lokasi: 'contoh', hubungan: 'contoh', status_nasabah: 'tunggu' }, L),
    };
  };

  fn.pelaku = async (u, id) => {
    /* Pengelola risiko melihat peta tanpa nama, tetapi layar Risiko dan Pencocokan memang
       menampilkan nama kepadanya. Kartu usaha yang tampil di dua layar itu boleh ia buka
       (keputusan Rafi, audit putaran 2); usaha lain tetap tertutup. */
    if (bisa(u, 'A') !== 'penuh') {
      if (u.peran !== 'RISK') wajib(u, 'A', 'penuh');
      const tampil = await q.get(`SELECT 1 x FROM sinyal_risiko WHERE id_pelaku = ?
        UNION SELECT 1 FROM validasi WHERE id_pelaku = ?`, id, id);
      if (!tampil) throw new Error('Kartu usaha ini tidak terbuka untuk Pengelola risiko');
    }
    const a = await atur();
    const { rantai, IL, L } = await konteks(u);
    const baris = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${L.sql})`, id, ...L.params);
    if (!baris) throw new Error('Usaha ini di luar wilayah yang bisa Anda lihat');
    await catatJejak(u, 'Kartu calon nasabah', [id]);

    /* multiplier: jumlah seluruh keturunan, bukan hanya anak langsung */
    const semua = await q.all('SELECT id_pelaku, induk_pelaku, lapisan FROM pelaku WHERE id_rantai = ?', rantai.id_rantai);
    const anakDari = new Map();
    for (const x of semua) {
      if (!x.induk_pelaku) continue;
      if (!anakDari.has(x.induk_pelaku)) anakDari.set(x.induk_pelaku, []);
      anakDari.get(x.induk_pelaku).push(x.id_pelaku);
    }
    let turunan = 0; const antre = [...(anakDari.get(id) || [])];
    while (antre.length) { const x = antre.pop(); turunan++; antre.push(...(anakDari.get(x) || [])); }

    /* Skor dihitung terhadap usaha selapis dalam lingkup yang sama dengan layar Prioritas.
       Dulu dihitung terhadap dirinya sendiri, sehingga kartu hampir selalu menulis skor 100
       padahal di daftar Prioritas skornya 77. */
    const selapis = await q.all(`SELECT * FROM pelaku WHERE lapisan = ? AND id_pelaku IN (${L.sql})`, baris.lapisan, ...L.params);
    const p = hitungSkor(selapis, a).find(x => x.id_pelaku === id) || hitungSkor([baris], a)[0];
    /* Anchor: kartu tanpa nilai prioritas dan tanpa jejak kunjungan BRI (audit putaran 2). */
    const anchor = u.peran === 'PRINCIPAL';
    const r = anchor ? null : await q.get('SELECT * FROM rujukan WHERE id_pelaku=? ORDER BY rowid DESC LIMIT 1', id);
    const pp = { ...p, umur_data: selisihHari(p.tanggal_pembaruan_data), info: IL[p.lapisan] };
    if (anchor) { delete pp.skor; delete pp.lampu_skor; delete pp.sudah_dikunjungi; delete pp.kantor_penanganan; }
    /* Siapa mengerjakan, mengawasi, memutus; penilaian layak; telat bayar (mentoring 17 Nov 2026). */
    const { tj } = await petaTanggungJawab();
    const t = anchor ? null : tj(p, r?.nama_mantri_penanggung_jawab);
    const pn = anchor ? null : await q.get('SELECT * FROM penilaian WHERE id_pelaku = ?', id);
    const bayar = bisa(u, 'E') === 'penuh' || DAFTAR_SINYAL_UNIT.includes(u.peran)
      ? await q.all('SELECT periode, hari_telat, sisa_pinjaman_rp FROM riwayat_bayar WHERE id_pelaku = ? ORDER BY periode DESC LIMIT 2', id) : [];
    return {
      pelaku: pp,
      tanggungJawab: t ? { pengerja: tanpaContoh(t.pengerja), pengawas: tanpaContoh(t.pengawas), pemutus: tanpaContoh(t.pemutus) } : null,
      penilaian: pn ? { layak: !!pn.layak, alasan: pn.alasan, oleh: tanpaContoh(pn.oleh), status: pn.status,
        pemutus: tanpaContoh(pn.pemutus), catatan: pn.catatan_pemutus } : null,
      telatBayar: bayar.map(b => ({ periode: b.periode, hari: b.hari_telat, kelompok: KELOMPOK_TELAT[kelompokTelat(b.hari_telat)].label, sisa: b.sisa_pinjaman_rp })),
      multiplier: { langsung: (anakDari.get(id) || []).length, seluruh: turunan },
      induk: p.induk_pelaku ? await q.get('SELECT id_pelaku,nama_badan_usaha,lapisan FROM pelaku WHERE id_pelaku=?', p.induk_pelaku) : null,
      anak: await q.all(`SELECT id_pelaku,nama_badan_usaha,lapisan,volume_pembelian_ton,frekuensi_pembelian
        FROM pelaku WHERE induk_pelaku=? ORDER BY volume_pembelian_ton DESC`, id),
      rujukan: r ? { ...r, status_pipeline: tahapDari(r), label_tahap: LABEL_TAHAP[tahapDari(r)],
        hari_sejak_rujukan: selisihHari(r.tanggal_dirujuk) } : null,
      riwayat: r ? (await q.all('SELECT * FROM riwayat_tahap WHERE id_rujukan=? ORDER BY waktu', r.id_rujukan))
        .map(x => ({ ...x, label: LABEL_TAHAP[x.ke] || x.ke })) : [],
      kunjungan: r ? await q.all('SELECT * FROM kunjungan WHERE id_rujukan=? ORDER BY tanggal DESC', r.id_rujukan) : [],
      validasi: bisa(u, 'C') === 'penuh'
        ? await q.get('SELECT * FROM validasi WHERE id_pelaku=? ORDER BY tanggal_validasi DESC LIMIT 1', id) : null,
      sinyal: bisa(u, 'E') !== 'tidak' ? await q.all('SELECT * FROM sinyal_risiko WHERE id_pelaku=?', id) : [],
      adaFoto: PERAN_LIHAT_FOTO.includes(u.peran) ? await adaFoto(id) : false,
    };
  };

  /* ---------- Layar B · Prioritas Kunjungan (dulu Pipeline) ----------
     Diubah atas masukan RO Jakarta (K-016): isinya mutu prospek dan urutan siapa
     didatangi lebih dulu, bukan tahapan rujukan. */
  fn.pipeline = async (u, saring = {}) => {
    const tingkat = wajib(u, 'B');
    const a = await atur();
    const { rantai, IL, L } = await konteks(u);
    let rows = hitungSkor(await q.all(
      `SELECT * FROM pelaku WHERE id_pelaku IN (${L.sql}) AND lapisan <> 'L0'`, ...L.params), a);

    const semuaWilayah = [...new Set(rows.map(p => p.kabupaten_kota))].sort();
    const semuaKantor = [...new Set(rows.map(p => p.kantor_penanganan).filter(Boolean))].sort();

    if (saring.lapisan) rows = rows.filter(p => p.lapisan === saring.lapisan);
    if (saring.wilayah) rows = rows.filter(p => p.kabupaten_kota === saring.wilayah);
    if (saring.kantor) rows = rows.filter(p => p.kantor_penanganan === saring.kantor);
    if (saring.minTon) rows = rows.filter(p => (p.volume_pembelian_ton || 0) >= Number(saring.minTon));
    if (saring.minRp) rows = rows.filter(p => (p.nilai_pembelian_rp || 0) >= Number(saring.minRp));
    if (saring.belumDikunjungi) rows = rows.filter(p => !p.sudah_dikunjungi);

    rows.sort((x, y) => (y.skor ?? -1) - (x.skor ?? -1));

    const utama = rows.filter(p => p.skor !== null && p.skor >= a.prioritas_hijau);
    const belum = rows.filter(p => !p.sudah_dikunjungi);
    const totalTon = rows.reduce((s, p) => s + (p.volume_pembelian_ton || 0), 0);
    const totalRp = rows.reduce((s, p) => s + (p.nilai_pembelian_rp || 0), 0);

    /* pembagian ke kantor: inti permintaan RO — dari sebaran ini, siapa ke cabang mana,
       dan kantor mana yang tertinggal (terlambat dikunjungi kunjungan). */
    const lewatSet = new Set((await q.all(`SELECT DISTINCT id_pelaku FROM rujukan
      WHERE id_pelaku IN (SELECT id_pelaku FROM pelaku WHERE id_pelaku IN (${L.sql}) AND sudah_dikunjungi = 0)
        AND ${SQL_LEWAT}`, ...L.params, a.tenggat_kunjungan)).map(x => x.id_pelaku));
    const perKantor = Object.values(rows.reduce((m, p) => {
      const k = p.kantor_penanganan || 'belum ditentukan';
      m[k] ||= { kantor: k, jumlah: 0, utama: 0, belum_dikunjungi: 0, lewat: 0, volume_ton: 0, nilai_rp: 0 };
      m[k].jumlah++;
      if (p.skor !== null && p.skor >= a.prioritas_hijau) m[k].utama++;
      if (!p.sudah_dikunjungi) m[k].belum_dikunjungi++;
      if (lewatSet.has(p.id_pelaku)) m[k].lewat++;
      m[k].volume_ton += p.volume_pembelian_ton || 0;
      m[k].nilai_rp += p.nilai_pembelian_rp || 0;
      return m;
    }, {})).sort((x, y) => y.belum_dikunjungi - x.belum_dikunjungi || y.jumlah - x.jumlah);

    /* Tampilan ringkas untuk korporat (mentoring 17 Nov 2026): satu baris per kantor cabang (dan kantor
       wilayah untuk distributor); unit baru tampil saat cabangnya dibuka. Dengan rupiah potensi dan
       berapa yang belum punya petugas. */
    const peta = await petaTanggungJawab();
    const kerja = await pengerjaUntuk(rows.map(p => p.id_pelaku));
    const tambahKe = (m, p) => {
      m.jumlah++; m.rp += p.nilai_pembelian_rp || 0;
      if (!p.sudah_dikunjungi) { m.belum_dikunjungi++; m.rpBelum += p.nilai_pembelian_rp || 0; }
      if (lewatSet.has(p.id_pelaku)) m.lewat++;
      if (!kerja.get(p.id_pelaku)?.m) m.tanpaPetugas++;
      if (p.skor !== null && p.skor >= a.prioritas_hijau) m.utama++;
    };
    const baru = (k) => ({ kantor: k, jumlah: 0, belum_dikunjungi: 0, lewat: 0, tanpaPetugas: 0, utama: 0, rp: 0, rpBelum: 0 });
    const cabangMap = new Map();
    for (const p of rows) {
      const kc = peta.cabangDari(p) || 'belum ditentukan';
      const m = cabangMap.get(kc) || { ...baru(kc), units: new Map() };
      tambahKe(m, p);
      const ku = p.lapisan === 'L3' ? p.unit_bri_terdekat : p.lapisan === 'L2' ? `${kc} (kios dan toko)` : 'Distributor';
      const mu = m.units.get(ku) || baru(ku);
      tambahKe(mu, p);
      m.units.set(ku, mu);
      cabangMap.set(kc, m);
    }
    const perCabang = [...cabangMap.values()].map(m => ({ ...m, units: [...m.units.values()].sort((x, y) => y.belum_dikunjungi - x.belum_dikunjungi) }))
      .sort((x, y) => y.belum_dikunjungi - x.belum_dikunjungi || y.jumlah - x.jumlah);

    const perLapisan = LAPISAN.filter(l => l !== 'L0').map(l => {
      const d = rows.filter(p => p.lapisan === l);
      return {
        lapisan: l, ...IL[l], jumlah: d.length,
        volume_ton: d.reduce((s, p) => s + (p.volume_pembelian_ton || 0), 0),
        belum_dikunjungi: d.filter(p => !p.sudah_dikunjungi).length,
      };
    });

    const kantorTerbanyakBelum = [...perKantor].sort((x, y) => y.belum_dikunjungi - x.belum_dikunjungi)[0];
    /* Pelaksana lapangan tidak butuh tahu pembagian antarkantor; yang dia butuhkan
       adalah berapa yang harus didatangi dan mulai dari siapa (arahan coach 16 Nov 2026). */
    const pelaksana = ['MANTRI', 'KEPALA_UNIT'].includes(u.peran);
    const hasil = {
      tingkat, perKantor, perCabang, perLapisan, totalRp,
      rantai: { id: rantai.id_rantai, nama: rantai.nama, anchor: rantai.anchor },
      satuan: rantai.satuan_volume || 'ton',
      insight: rows.length === 0
        ? `Belum ada calon nasabah pada rantai ${rantai.nama} dengan saringan ini.`
        : pelaksana
          ? `${belum.length} calon nasabah belum didatangi. Mulai dari nama teratas.`
          : (kantorTerbanyakBelum && kantorTerbanyakBelum.belum_dikunjungi
              ? `${kantorTerbanyakBelum.kantor} paling banyak tertinggal. Klik kantornya untuk melihat siapa yang perlu didatangi.`
              : `${utama.length} calon nasabah layak didahulukan.`),
      angka: pelaksana ? [
        { nama: 'Belum didatangi', nilai: belum.length, satuan: `dari ${rows.length} calon nasabah`, nada: 'perhatian' },
        { nama: 'Layak didahulukan', nilai: utama.length, satuan: 'belanja besar dan rutin' },
      ] : [
        { nama: 'Layak didahulukan', nilai: utama.length, satuan: `dari ${rows.length} calon nasabah` },
        { nama: 'Belum didatangi', nilai: belum.length, satuan: `${angkaID(pst(belum.length, rows.length))}% dari seluruhnya`, nada: 'perhatian' },
        /* Audit 17 Nov: "jumlah kantor BRI" tidak memicu tindakan apa pun; diganti yang terlambat. */
        { nama: 'Terlambat dikunjungi', nilai: lewatSet.size, satuan: `di ${perKantor.filter(k => k.lewat).length} dari ${perKantor.length} kantor`, nada: 'bahaya' },
      ],
      pilihan: { wilayah: semuaWilayah, kantor: semuaKantor, lapisan: LAPISAN.filter(l => l !== 'L0').map(l => ({ ...IL[l], lapisan: l })) },
      saring,
      bobot: { lama_usaha: a.bobot_lama_usaha, frekuensi: a.bobot_frekuensi, volume: a.bobot_volume, acuan_lama: a.acuan_lama_usaha },
      ambang: { hijau: a.prioritas_hijau, kuning: a.prioritas_kuning },
      metrik: [
        { nama: 'Prospek dalam saringan', nilai: rows.length, satuan: 'calon nasabah', lampu: 'netral',
          catatan: 'setelah penyaring diterapkan' },
        { nama: 'Prospek utama', nilai: utama.length, satuan: 'calon nasabah', lampu: utama.length ? 'hijau' : 'kuning',
          catatan: `nilai prioritas ${a.prioritas_hijau} ke atas` },
        { nama: 'Belum dikunjungi', nilai: belum.length, satuan: 'calon nasabah',
          lampu: lampu(pst(belum.length, rows.length), 30, 60, 'turun'), catatan: 'menurut tanda unit kerja' },
        { nama: 'Volume dalam saringan', nilai: Math.round(totalTon), satuan: `${rantai.satuan_volume || 'ton'}/bulan`, lampu: 'netral',
          catatan: `setara Rp${Math.round(totalRp / 1e9)} miliar per bulan` },
      ],
      pita: await pita({ lama_usaha: 'contoh', frekuensi: 'contoh', volume: 'contoh', nilai_transaksi_bri: 'tunggu' }, L),
    };

    if (tingkat === 'penuh') {
      const ringkas = ringkasPelaku(IL);
      await catatJejak(u, 'B · Prioritas Kunjungan', rows.map(p => p.id_pelaku));
      hasil.prospek = rows.map(ringkas);
      const belumRows = rows.filter(p => !p.sudah_dikunjungi);
      hasil.teratas = belumRows.slice(0, 10).map(ringkas);
      /* Skor dinormalkan per lapisan, jadi satu PUD tidak boleh diadu dengan satu kelompok tani
         dalam satu daftar. Tanpa penyaring lapisan, daftar teratas dipecah per lapisan:
         RO menggarap PUD, kantor cabang menggarap PPTS, unit menggarap jaringan hilir. */
      hasil.teratasPerLapisan = saring.lapisan ? null
        : LAPISAN.filter(l => l !== 'L0').map(l => ({
            lapisan: l, ...IL[l],
            daftar: belumRows.filter(p => p.lapisan === l).slice(0, 5).map(ringkas),
          })).filter(x => x.daftar.length);
    }
    return hasil;
  };

  /* ---------- Layar C · Validasi ---------- */
  fn.validasi = async (u) => {
    const tingkat = wajib(u, 'C');
    const a = await atur();
    const { rantai, IL, L } = await konteks(u);
    const rows = await q.all(`SELECT v.*, p.nama_badan_usaha, p.lapisan, p.kabupaten_kota, p.kantor_penanganan, p.sudah_dikunjungi
      FROM validasi v JOIN pelaku p ON p.id_pelaku = v.id_pelaku
      WHERE v.id_pelaku IN (${L.sql}) ORDER BY v.skor_kemiripan_nama`, ...L.params);
    const dengan = rows.map(v => ({ ...v, hasil: hasilCocok(v.skor_kemiripan_nama, a) }));
    const daftar = await q.get('SELECT MAX(berlaku_sejak) t, COUNT(*) n FROM daftar_resmi_principal WHERE id_rantai = ?', rantai.id_rantai);
    const kunjungan = await q.get(`SELECT COUNT(*) n, SUM(sudah_dikunjungi) k FROM pelaku
      WHERE id_pelaku IN (${L.sql}) AND lapisan <> 'L0'`, ...L.params);

    const perluTinjau = dengan.filter(v => v.hasil === 'perlu_ditinjau' && !v.diputuskan_oleh).length;
    const hasil = {
      tingkat, total: dengan.length,
      rantai: { id: rantai.id_rantai, nama: rantai.nama },
      insight: dengan.length === 0
        ? `Belum ada usaha yang perlu dicocokkan pada rantai ${rantai.nama}.`
        : perluTinjau ? `${perluTinjau} usaha menunggu dicek.` : 'Semua sudah dicek.',
      angka: [
        { nama: 'Sudah didatangi', nilai: kunjungan?.k ?? 0, satuan: `dari ${kunjungan?.n ?? 0} calon nasabah` },
        { nama: 'Menunggu diputuskan', nilai: perluTinjau, satuan: 'usaha', nada: 'perhatian' },
        { nama: 'Tidak cocok', nilai: dengan.filter(v => v.hasil === 'tidak_cocok').length, satuan: 'bukan jaringan anchor' },
      ],
      hitung: ['cocok', 'perlu_ditinjau', 'tidak_cocok'].map(h => ({ hasil: h, jumlah: dengan.filter(v => v.hasil === h).length })),
      ambang: { cocok: a.ambang_cocok, tinjau: a.ambang_tinjau },
      daftarResmi: { jumlah: daftar.n, berlaku_sejak: daftar.t, umur_hari: daftar.t ? selisihHari(daftar.t) : null },
      kunjungan: { total: kunjungan?.n ?? 0, sudah: kunjungan?.k ?? 0, belum: (kunjungan?.n ?? 0) - (kunjungan?.k ?? 0) },
      alasanTersedia: alasanBoleh(u),
      bolehPutus: tingkat === 'penuh' && BOLEH_MEMUTUS.includes(u.peran),
      pita: await pita({ klaim: 'contoh', skor: 'contoh', daftar_resmi: 'contoh', status_kunjungan: 'contoh', bukti: 'tunggu' }, L),
    };
    if (tingkat === 'penuh') {
      await catatJejak(u, 'C · Validasi', dengan.map(v => v.id_pelaku));
      hasil.bolehLihatFoto = PERAN_LIHAT_FOTO.includes(u.peran);
      const berfoto = hasil.bolehLihatFoto ? await setFoto(dengan.map(v => v.id_pelaku)) : new Set();
      hasil.antrean = dengan.filter(v => v.hasil === 'perlu_ditinjau' && !v.diputuskan_oleh).map(v => ({
        id_validasi: v.id_validasi, id_pelaku: v.id_pelaku, nama: v.nama_badan_usaha, lapisan: v.lapisan,
        kode_lapisan: IL[v.lapisan].kode, wilayah: v.kabupaten_kota, kantor: v.kantor_penanganan,
        klaim: v.klaim_pelaku, skor: v.skor_kemiripan_nama, bukti: v.bukti_pendukung,
        sudah_dikunjungi: !!v.sudah_dikunjungi, tanggal: v.tanggal_validasi.slice(0, 10),
        adaFoto: berfoto.has(v.id_pelaku),
      }));
      hasil.diputus = dengan.filter(v => v.diputuskan_oleh)
        .sort((x, y) => String(y.tanggal_validasi).localeCompare(String(x.tanggal_validasi)))
        .slice(0, 30)
        .map(v => ({
          id_pelaku: v.id_pelaku, nama: v.nama_badan_usaha, hasil: v.hasil_cocok,
          alasan: v.alasan_tidak_cocok, oleh: v.diputuskan_oleh, tanggal: String(v.tanggal_validasi).slice(0, 10),
          adaFoto: berfoto.has(v.id_pelaku),
        }));
    }
    return hasil;
  };

  /* Peran yang boleh MEMUTUS pencocokan. Pengelola risiko boleh melihat antreannya, tetapi
     tidak memutus (keputusan Rafi, audit putaran 2): yang memutus adalah yang mengenal usahanya. */
  const BOLEH_MEMUTUS = ['PRINCIPAL', 'RM_CB', 'KEPALA_UNIT', 'MANTRI', 'CABANG', 'RM_CABANG', 'ADMIN'];
  /* Anchor pemilik daftar resmi, jadi hanya dia yang paling tahu "mitra kami atau bukan". Alasan
     lapangan (usaha tutup, alamat tidak ketemu) hanya diketahui yang datang (audit 17 Nov 2026). */
  function alasanBoleh(u) { return u.peran === 'PRINCIPAL' ? ['bukan jaringan resmi anchor'] : ALASAN_TIDAK_COCOK; }
  fn.putusValidasi = async (u, id, putusan, alasan) => {
    wajib(u, 'C', 'penuh');
    if (!BOLEH_MEMUTUS.includes(u.peran)) throw new Error(`${NAMA_PERAN[u.peran]} hanya melihat antrean pencocokan, tidak memutuskannya`);
    if (!['cocok', 'tidak_cocok'].includes(putusan)) throw new Error('Putusan harus cocok atau tidak cocok');
    if (putusan === 'tidak_cocok' && !alasan) throw new Error('Putusan tidak cocok wajib disertai alasan');
    if (putusan === 'tidak_cocok' && u.peran === 'PRINCIPAL' && !alasanBoleh(u).includes(alasan))
      throw new Error('Anchor hanya menjawab apakah usaha ini jaringan resminya');
    if (putusan === 'tidak_cocok') alasan = alasanSah(alasan, alasanBoleh(u));
    const { L } = await konteks(u);
    const v = await q.get(`SELECT * FROM validasi WHERE id_validasi = ? AND id_pelaku IN (${L.sql})`, id, ...L.params);
    if (!v) throw new Error('Usaha ini di luar wilayah yang bisa Anda lihat');
    await q.run('UPDATE validasi SET hasil_cocok=?, diputuskan_oleh=?, tanggal_validasi=?, alasan_tidak_cocok=? WHERE id_validasi=?',
      putusan, u.nama, new Date().toISOString(), putusan === 'tidak_cocok' ? alasan : null, id);
    return fn.validasi(u);
  };

  /* Tanda "sudah / belum dikunjungi" oleh unit kerja — pindah ke modul C atas masukan RO. */
  fn.tandaiKunjungan = async (u, idPelaku, sudah) => {
    wajib(u, 'B', 'penuh');
    const { L } = await konteks(u);
    const p = await q.get(`SELECT id_pelaku, sudah_dikunjungi FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${L.sql})`, idPelaku, ...L.params);
    if (!p) throw new Error('Usaha ini di luar wilayah yang bisa Anda lihat');
    /* Jalur lama ini tidak membawa foto, jadi tidak boleh dipakai untuk menandai kunjungan baru. */
    if (sudah && !p.sudah_dikunjungi && !(await adaFoto(idPelaku)))
      throw new Error('Foto bukti kunjungan wajib dilampirkan. Catat lewat lembar kunjungan.');
    await q.run('UPDATE pelaku SET sudah_dikunjungi=? WHERE id_pelaku=?', sudah ? 1 : 0, idPelaku);
    if (!sudah) await q.run('DELETE FROM foto_kunjungan WHERE id_pelaku = ?', idPelaku);
    await catatJejak(u, 'C · Tanda kunjungan', [idPelaku]);
    return { id_pelaku: idPelaku, sudah_dikunjungi: !!sudah };
  };

  /* ---------- Layar D · Kebocoran ---------- */
  fn.kebocoran = async (u) => {
    const tingkat = wajib(u, 'D');
    const { rantai, IL, L } = await konteks(u);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);
    const ada = await q.get('SELECT COUNT(*) n FROM transaksi_bulanan');
    const alat = { L0: ['Qlola'], L1: ['Qlola', 'BritAma Bisnis'], L2: ['BRImo Bisnis', 'BritAma Bisnis'], L3: ['BRImo', 'BRILink'] };
    const tangga = LAPISAN.map(l => ({
      lapisan: l, ...IL[l], alat: alat[l],
      jumlah_pelaku: hitung.find(x => x.lapisan === l)?.n ?? 0,
    }));
    return {
      tingkat, tangga, adaData: (ada?.n ?? 0) > 0,
      rantai: { id: rantai.id_rantai, nama: rantai.nama },
      /* Arahan coach 16 Nov: satu kalimat jujur lebih kuat daripada kotak-kotak kosong. */
      insight: 'Belum bisa dihitung: datanya ada di sistem bank dan di anchor.',
      porsiPerLapisan: LAPISAN.map(l => ({ lapisan: l, ...IL[l], porsi: null, keadaan: 'tunggu' })),
      tren: { periode: [], nilai: [], keadaan: 'tunggu' },
      danaMurah: { saldo_mengendap: null, keadaan: 'tunggu' },
      alasanTunggu: [
        'Nilai transaksi yang lewat BRI: ada di sistem bank, belum ada izin aksesnya',
        'Nilai penjualan seluruh rantai: dipegang anchor dan distributor, belum ada kesepakatan berbagi data',
        'Saldo yang mengendap di BRI: ada di sistem bank, belum ada izin aksesnya',
      ],
      pita: await pita({ porsi_kanal: 'tunggu', tren: 'tunggu', saldo: 'tunggu', struktur_lapisan: 'contoh' }, L),
    };
  };

  /* ---------- Layar E · Risiko ---------- */
  fn.risiko = async (u) => {
    const tingkat = wajib(u, 'E');
    const a = await atur();
    const { rantai, IL, L } = await konteks(u);
    const sinyal = await q.all(`SELECT s.*, p.lapisan, p.nama_badan_usaha, p.kabupaten_kota, p.unit_bri_terdekat, p.kantor_penanganan
      FROM sinyal_risiko s LEFT JOIN pelaku p ON p.id_pelaku = s.id_pelaku
      WHERE s.id_pelaku IS NULL OR s.id_pelaku IN (${L.sql})`, ...L.params);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);

    const perLapisan = LAPISAN.map(l => {
      const total = hitung.find(x => x.lapisan === l)?.n ?? 0;
      const kena = new Set(sinyal.filter(s => s.lapisan === l).map(s => s.id_pelaku)).size;
      const p = pst(kena, total);
      return { lapisan: l, ...IL[l], total, bersinyal: kena, persen: p,
        lampu: lampu(p, a.sinyal_hijau, a.sinyal_kuning, 'turun') };
    });

    const komponen = [
      { nama: `Tunggakan ${IL.L3.kode.toLowerCase()}`, bobot: a.bobot_tunggakan_l3, nilai: null, keadaan: 'tunggu', sumber: 'sistem bank' },
      { nama: `Tunggakan ${IL.L2.kode}`, bobot: a.bobot_tunggakan_l2, nilai: null, keadaan: 'tunggu', sumber: 'sistem bank' },
      { nama: `Penurunan transaksi ${IL.L1.kode}`, bobot: a.bobot_transaksi_l1, nilai: null, keadaan: 'tunggu', sumber: 'data transaksi bank' },
      { nama: 'Kondisi ekonomi sektor', bobot: a.bobot_tekanan_sektor,
        nilai: sinyal.filter(s => s.jenis === 'tekanan_sektor').reduce((m, s) => Math.max(m, s.nilai || 0), 0) || null,
        keadaan: 'contoh', sumber: 'indikator publik' },
    ];

    /* Riwayat telat bayar (keputusan Rafi 18 Nov 2026, pengganti kolektibilitas). Dari unggahan berkala
       pengelola risiko; JARI tidak tersambung ke sistem inti. Dua periode terakhir supaya yang
       memburuk terlihat. Angka contoh. */
    const periode = (await q.all(`SELECT DISTINCT periode FROM riwayat_bayar ORDER BY periode DESC LIMIT 2`)).map(x => x.periode);
    const bayar = periode.length ? await q.all(`SELECT b.*, p.nama_badan_usaha, p.lapisan, p.kabupaten_kota, p.kantor_penanganan
      FROM riwayat_bayar b JOIN pelaku p ON p.id_pelaku = b.id_pelaku
      WHERE b.periode IN (${periode.map(() => '?').join(',')}) AND b.id_pelaku IN (${L.sql})`, ...periode, ...L.params) : [];
    const kini = bayar.filter(b => b.periode === periode[0]);
    const lalu = new Map(bayar.filter(b => b.periode === periode[1]).map(b => [b.id_pelaku, b.hari_telat]));
    const totalUsaha = hitung.filter(x => x.lapisan !== 'L0').reduce((s, x) => s + x.n, 0);
    const lebih30 = kini.filter(b => b.hari_telat > 30).length;
    const memburuk = kini.filter(b => lalu.has(b.id_pelaku) && kelompokTelat(b.hari_telat) > kelompokTelat(lalu.get(b.id_pelaku)));
    const diunggah = await q.get('SELECT MAX(diunggah) t, MAX(diunggah_oleh) o FROM riwayat_bayar WHERE periode = ?', periode[0] || '');
    const telat = {
      periode: periode[0] || null, periodeLalu: periode[1] || null, diunggah: diunggah?.t || null,
      totalUsaha, punyaPinjaman: kini.length, lebih30, memburuk: memburuk.length,
      perKelompok: KELOMPOK_TELAT.map((k, i) => ({ kode: k.kode, label: k.label, jumlah: kini.filter(b => kelompokTelat(b.hari_telat) === i).length })),
    };

    const bersinyal = new Set(sinyal.filter(s => s.id_pelaku).map(s => s.id_pelaku)).size;
    const hasil = {
      tingkat, perLapisan, komponen, telat,
      rantai: { id: rantai.id_rantai, nama: rantai.nama },
      insight: [bersinyal ? `${bersinyal} usaha punya catatan tim Risk.` : 'Belum ada catatan tim Risk.',
        lebih30 ? `${lebih30} usaha telat bayar lebih dari 30 hari${memburuk.length ? `, ${memburuk.length} memburuk dari bulan lalu` : ''}.` : ''].filter(Boolean).join(' '),
      indeks: { nilai: null, keadaan: 'tunggu', lampu: 'tunggu', ambang: { hijau: a.berantai_hijau, kuning: a.berantai_kuning } },
      tekananLuar: await indikator(),
      konsentrasi: { nilai: null, keadaan: 'tunggu', alasan: 'butuh data pinjaman per distributor dari sistem bank' },
      pita: await pita({ sinyal_lapangan: 'contoh', indikator_publik: 'contoh', telat_bayar: 'contoh', tunggakan: 'tunggu', eksposur: 'tunggu' }, L),
      bolehUnggah: ['RISK', 'ADMIN'].includes(u.peran),
      /* Hanya tim Risk yang menulis catatan per nasabah, bukan Mantri atau RM (mentoring 4). */
      bolehCatat: ['RISK', 'ADMIN'].includes(u.peran), jenisRisiko: JENIS_RISIKO,
    };

    if (tingkat === 'penuh' || DAFTAR_SINYAL_UNIT.includes(u.peran)) {
      /* Nama usaha hanya untuk peran yang memang menangani atau menilai risikonya. */
      telat.daftar = kini.filter(b => b.hari_telat > 0)
        .sort((x, y) => y.hari_telat - x.hari_telat || (y.sisa_pinjaman_rp || 0) - (x.sisa_pinjaman_rp || 0))
        .map(b => ({ id_pelaku: b.id_pelaku, nama: b.nama_badan_usaha, kode_lapisan: IL[b.lapisan]?.kode,
          wilayah: b.kabupaten_kota, kantor: b.kantor_penanganan, hari: b.hari_telat,
          kelompok: KELOMPOK_TELAT[kelompokTelat(b.hari_telat)].label, sisa: b.sisa_pinjaman_rp,
          hariLalu: lalu.has(b.id_pelaku) ? lalu.get(b.id_pelaku) : null,
          memburuk: lalu.has(b.id_pelaku) && kelompokTelat(b.hari_telat) > kelompokTelat(lalu.get(b.id_pelaku)) }));
      hasil.daftarPantau = sinyal.filter(s => s.id_pelaku).map(s => ({
        id_pelaku: s.id_pelaku, nama: s.nama_badan_usaha, lapisan: s.lapisan,
        kode_lapisan: IL[s.lapisan]?.kode, wilayah: s.kabupaten_kota,
        kantor: s.kantor_penanganan, jenis: s.jenis, sejak: s.aktif_sejak,
        keterangan: s.keterangan, sumber: s.sumber, id: s.id_sinyal,
        label: JENIS_RISIKO[s.jenis] || s.jenis.replace(/_/g, ' '), oleh: tanpaContoh(s.oleh), dicatat: s.dicatat,
      }));
      await catatJejak(u, 'E · Risiko', [...hasil.daftarPantau.map(d => d.id_pelaku), ...telat.daftar.map(d => d.id_pelaku)]);
    }
    return hasil;
  };

  /* ---------- Catatan risiko per nasabah (mentoring 4, 9 Des 2026) ----------
     Mas Dio: catatan seperti "perputaran melambat" tidak mungkin ditulis Mantri atau RM, karena
     mereka tidak akan mengakui keburukan nasabahnya sendiri. Jadi hanya tim Risk yang menulis,
     per nasabah di cabangnya, dari data nasabah akhir bulan. */
  const hanyaRisk = (u) => { if (!['RISK', 'ADMIN'].includes(u.peran)) throw new Error('Catatan risiko hanya ditulis tim Risk'); };
  fn.cariUsahaRisiko = async (u, kata) => {
    hanyaRisk(u);
    const k = teks(kata, 60);
    if (!k || k.length < 2) return [];
    /* Hanya rantai yang sedang dibuka, supaya catatan yang baru disimpan langsung tampil di daftar. */
    const D = lingkupPeran(u), rantai = await rantaiAktif(u);
    return (await q.all(`SELECT id_pelaku id, nama_badan_usaha nama, lapisan, kabupaten_kota wilayah FROM pelaku
      WHERE lapisan <> 'L0' AND id_rantai = ? AND id_pelaku IN (${D.sql}) AND lower(nama_badan_usaha) LIKE ? ORDER BY nama_badan_usaha LIMIT 12`,
      rantai.id_rantai, ...D.params, '%' + k.toLowerCase() + '%'));
  };
  fn.catatRisiko = async (u, id, jenis, keterangan) => {
    hanyaRisk(u);
    if (!JENIS_RISIKO[jenis]) throw new Error('Pilih jenis catatannya');
    const ket = teks(keterangan, 200);
    if (jenis === 'lainnya' && !ket) throw new Error('Tulis keterangannya untuk jenis Lainnya');
    const D = lingkupPeran(u);
    const p = await q.get(`SELECT id_pelaku FROM pelaku WHERE id_pelaku = ? AND lapisan <> 'L0' AND id_pelaku IN (${D.sql})`, id, ...D.params);
    if (!p) throw new Error('Usaha ini di luar cabang Anda');
    const kini = new Date().toISOString();
    await q.run(`INSERT INTO sinyal_risiko (id_pelaku, jenis, nilai, aktif_sejak, sumber, keterangan, oleh, dicatat)
      VALUES (?,?,?,?,?,?,?,?)`, id, jenis, null, hariIni(), 'internal', ket || null, u.nama, kini);
    await catatJejak(u, 'Risiko · catat nasabah', [id]);
    return { id, jenis };
  };
  fn.cabutRisiko = async (u, idSinyal) => {
    hanyaRisk(u);
    const D = lingkupPeran(u);
    const s = await q.get(`SELECT id_sinyal, id_pelaku FROM sinyal_risiko WHERE id_sinyal = ? AND id_pelaku IN (${D.sql})`, idSinyal, ...D.params);
    if (!s) throw new Error('Catatan tidak ditemukan di cabang Anda');
    await q.run('DELETE FROM sinyal_risiko WHERE id_sinyal = ?', idSinyal);
    await catatJejak(u, 'Risiko · cabut catatan', [s.id_pelaku]);
    return true;
  };

  /* ---------- Admin ---------- */
  fn.pengaturan = async (u) => {
    if (u.peran !== 'ADMIN') throw new Error('Hanya Admin yang boleh membuka pengaturan');
    return (await semuaPengaturan()).map(p => ({ ...p, batas: batasPengaturan(p.kunci) }));
  };
  const batasPengaturan = (k) => BATAS_PENGATURAN[k]
    || Object.entries(BATAS_BAWAAN).find(([awal]) => k.startsWith(awal))?.[1] || null;
  fn.simpanPengaturan = async (u, kunci, nilai) => {
    if (u.peran !== 'ADMIN') throw new Error('Hanya Admin yang boleh mengubah pengaturan');
    const n = parseFloat(nilai);
    if (Number.isNaN(n)) throw new Error('Nilai harus angka');
    const b = batasPengaturan(kunci);
    if (b && (n < b[0] || n > b[1])) throw new Error(`Nilai harus antara ${angkaID(b[0])} dan ${angkaID(b[1])}`);
    const { changes } = await q.run('UPDATE pengaturan SET nilai=? WHERE kunci=?', String(n), kunci);
    if (!changes) throw new Error('Kunci pengaturan tidak dikenali');
    return semuaPengaturan();
  };
  fn.jejak = async (u) => {
    if (!['ADMIN', 'RISK'].includes(u.peran)) throw new Error('Hanya Admin dan Pengelola risiko yang boleh membuka jejak akses');
    return q.all('SELECT * FROM jejak_akses ORDER BY id DESC LIMIT 200');
  };
  fn.indikator = async () => indikator();

  return { fn, pengguna };
}

/* Dipakai server lokal maupun Worker. `lokal` menentukan apakah daftar PIN boleh tampil. */
export async function tanganiPermintaan({ fn, pengguna }, badan, lokal, ip = 'tanpa-alamat') {
  const { fn: nama, args = [], token } = badan || {};
  const f = Object.prototype.hasOwnProperty.call(fn, nama) ? fn[nama] : null;
  if (typeof f !== 'function') return { kode: 404, jawab: { ok: false, error: `Fungsi "${nama}" tidak ada` } };
  if (f.hanyaLokal && !lokal) return { kode: 200, jawab: { ok: false, error: 'Daftar PIN hanya tampil saat dijalankan di localhost' } };
  try {
    const u = f.tanpaToken ? null : await pengguna(token);
    const hasil = nama === 'keluar' ? await f(u, token)
      : nama === 'masuk' ? await f(u, args[0], ip)
      : await f(u, ...args);
    return { kode: 200, jawab: { ok: true, hasil } };
  } catch (e) {
    return { kode: 200, jawab: { ok: false, error: e.message } };
  }
}
