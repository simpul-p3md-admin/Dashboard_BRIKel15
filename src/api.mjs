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
  RISK:        { A: 'agregat', B: 'agregat', C: 'penuh', D: 'penuh',   E: 'penuh' },
  ADMIN:       { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'penuh',   E: 'penuh' },
};
const DAFTAR_SINYAL_UNIT = ['KEPALA_UNIT', 'MANTRI'];
/* Halaman direksi: peran yang memandang lebih dari satu kantor. Pelaksana lapangan dan
   perwakilan anchor tidak, karena lingkupnya memang satu unit atau satu jaringan. */
const PERAN_DIREKSI = ['RM_CB', 'RO', 'RISK', 'ADMIN'];
const PELAKSANA = ['MANTRI', 'KEPALA_UNIT'];
/* Peran yang boleh melihat foto bukti kunjungan (keputusan Rafi, 16 Nov 2026). */
const PERAN_LIHAT_FOTO = ['MANTRI', 'KEPALA_UNIT', 'RO', 'RM_CB', 'ADMIN'];
const MAKS_FOTO = 700000;   // panjang teks base64, sekitar 500 KB berkas
const SESI_JAM = 12;
/* Batas wajar tiap pengaturan (audit putaran 2: dulu tenggat −5 hari pun diterima). */
const BATAS_PENGATURAN = {
  tenggat_kunjungan: [1, 60], batas_mangkrak: [1, 365], acuan_lama_usaha: [1, 50],
  prioritas_hijau: [0, 100], prioritas_kuning: [0, 100], ambang_cocok: [0, 100], ambang_tinjau: [0, 100],
  tampilkan_pin_masuk: [0, 1],
};
const BATAS_BAWAAN = { bobot_: [0, 1], cakupan_: [0, 100], porsi_: [0, 100], konsentrasi_: [0, 100], sinyal_: [0, 100],
  berantai_: [0, 100], kesegaran_: [1, 365] };
/* Nama peran yang dibaca pengguna. Kode peran (RM_CB, KEPALA_UNIT) hanya untuk mesin. */
export const NAMA_PERAN = {
  PRINCIPAL: 'Perwakilan anchor', RM_CB: 'RM Corporate Banking', RO: 'Kantor wilayah (RO)',
  KEPALA_UNIT: 'Kepala Unit', MANTRI: 'Mantri', RISK: 'Pengelola risiko', ADMIN: 'Admin',
};
const angkaID = (n) => (n === null || n === undefined ? '—' : String(n).replace('.', ','));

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
/* Menjelaskan DARI MANA daftar usaha yang sungguhan akan diambil. Di purwarupa kelima rantai
   sama-sama berisi angka contoh; yang berbeda adalah seberapa mudah daftar aslinya didapat. */
const LABEL_STATUS_DATA = {
  terbuka: 'Daftar usahanya terbuka untuk umum',
  sebagian: 'Sebagian dari sumber umum, sisanya dari anchor',
  menunggu: 'Daftar usahanya harus diminta ke anchor',
};

const TAHAP = ['dirujuk', 'diterima_unit', 'dikunjungi', 'rekening_dibuka', 'debitur'];
const LABEL_TAHAP = {
  dirujuk: 'Masuk daftar', diterima_unit: 'Diterima kantor', dikunjungi: 'Dikunjungi',
  rekening_dibuka: 'Rekening dibuka', debitur: 'Debitur', keluar: 'Keluar',
};
const ALASAN_TIDAK_COCOK = [
  'bukan jaringan resmi anchor', 'usaha tidak aktif lagi', 'alamat tidak ditemukan',
  'skala usaha tidak sesuai segmen', 'pemilik menolak didata',
];

const hariIni = () => new Date().toISOString().slice(0, 10);
const selisihHari = (a, b = hariIni()) => Math.round((new Date(b) - new Date(a)) / 864e5);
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
      case 'RM_CB': case 'RISK': case 'ADMIN':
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
      case 'KEPALA_UNIT':
        return { sql: 'SELECT id_pelaku FROM pelaku WHERE unit_bri_terdekat = ?', params: [u.lingkup_unit] };
      case 'MANTRI':
        return {
          sql: `SELECT id_pelaku FROM rujukan WHERE nama_mantri_penanggung_jawab = ?
                UNION SELECT id_pelaku FROM pelaku WHERE unit_bri_terdekat = ? AND lapisan = 'L3'`,
          params: [u.nama, u.lingkup_unit],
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
    skor: p.skor, lampu: p.lampu_skor, sudah_dikunjungi: !!p.sudah_dikunjungi,
  });

  /* ================= fungsi API ================= */
  const fn = {};

  fn.versi = async () => ({ versi: '2.0.0', nama: 'Dashboard Pengawalan Pipeline', mode: 'prototipe' });
  fn.istilah = async () => ({ alasanTidakCocok: ALASAN_TIDAK_COCOK, statusData: LABEL_STATUS_DATA });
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
    const token = acakToken();
    await q.run('INSERT INTO sesi (token,id_pengguna,dibuat) VALUES (?,?,?)', token, p.id_pengguna, new Date().toISOString());
    return { token, saya: await fn.saya(p) };
  };
  fn.masuk.tanpaToken = true;

  /* Daftar PIN sengaja ditampilkan di halaman masuk (keputusan Rafi, 16 Nov 2026): purwarupa ini
     dibagikan untuk dicoba, seluruh isinya data contoh, dan tidak tersambung ke sistem mana pun.
     Bila suatu saat dipakai dengan data sungguhan, kembalikan `fn.daftarPin.hanyaLokal = true`. */
  /* Audit putaran 2: daftar ini bisa dimatikan Admin lewat Pengaturan sebelum uji kegunaan
     ke pengguna sungguhan, tanpa perlu mengubah kode. */
  fn.daftarPin = async () => {
    const a = await atur();
    if (a.tampilkan_pin_masuk === 0) return [];
    return (await q.all('SELECT nama,jabatan,peran,pin FROM pengguna ORDER BY rowid'))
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
        : u.peran === 'PRINCIPAL' ? 'Jaringan sendiri' : 'Seluruh wilayah',
      lingkupRinci: u.peran === 'RO' ? (u.lingkup_wilayah || '').split('|').join(', ') : null,
      akses: AKSES[u.peran], jumlahPelaku: n?.n ?? 0, lapisan: infoLapisan(rantai),
      rantai: { id: rantai.id_rantai, nama: rantai.nama, anchor: rantai.anchor, sektor: rantai.sektor,
                status_data: rantai.status_data, label_status: LABEL_STATUS_DATA[rantai.status_data],
                satuan: rantai.satuan_volume || 'ton' },
      jumlahRantai: semua.length,
      bolehDireksi: PERAN_DIREKSI.includes(u.peran) && AKSES[u.peran]?.A !== 'tidak',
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

  /* Alasan didahulukan, dalam kata, bukan angka skor. */
  function alasanDidahulukan(p, maks) {
    const s = [];
    if (maks.v && (p.volume_pembelian_ton || 0) / maks.v >= .6) s.push('belanja besar');
    if (maks.f && (p.frekuensi_pembelian || 0) / maks.f >= .6) s.push('belanja rutin');
    const teks = s.length ? s.join(' dan ') : 'belanja sedang';
    return teks.charAt(0).toUpperCase() + teks.slice(1) + (p.lama_usaha ? ` · usaha ${p.lama_usaha} tahun` : '');
  }

  fn.kunjunganSaya = async (u) => {
    if (!PELAKSANA.includes(u.peran)) throw new Error('Daftar kunjungan hanya untuk Kepala Unit dan Mantri');
    const a = await atur();
    const { semua, syarat, prm } = await syaratLapangan(u);
    const mentah = await q.all(`SELECT * FROM pelaku WHERE ${syarat}`, ...prm);
    const rantaiById = Object.fromEntries(semua.map(c => [c.id_rantai, c]));
    const rows = [];
    for (const c of semua) rows.push(...hitungSkor(mentah.filter(p => p.id_rantai === c.id_rantai), a));
    const maks = {};
    for (const p of rows) {
      const m = maks[p.id_rantai + p.lapisan] ||= { v: 0, f: 0 };
      m.v = Math.max(m.v, p.volume_pembelian_ton || 0); m.f = Math.max(m.f, p.frekuensi_pembelian || 0);
    }
    const dalam = `SELECT id_pelaku FROM pelaku WHERE ${syarat}`;
    const lewat = new Set((await q.all(`SELECT DISTINCT id_pelaku FROM rujukan
      WHERE id_pelaku IN (${dalam} AND sudah_dikunjungi = 0) AND tanggal_diterima_unit IS NOT NULL
        AND alasan_keluar IS NULL AND julianday(date('now')) - julianday(tanggal_diterima_unit) > ?`,
      ...prm, a.tenggat_kunjungan)).map(x => x.id_pelaku));
    const waspada = new Set((await q.all(`SELECT DISTINCT id_pelaku FROM sinyal_risiko WHERE id_pelaku IN (${dalam})`, ...prm))
      .map(x => x.id_pelaku));
    const hasil = {};
    for (const v of await q.all(`SELECT id_pelaku, hasil_cocok, skor_kemiripan_nama, alasan_tidak_cocok FROM validasi
      WHERE id_pelaku IN (${dalam}) ORDER BY tanggal_validasi`, ...prm)) hasil[v.id_pelaku] = v;
    const berfoto = new Set((await q.all(`SELECT id_pelaku FROM foto_kunjungan WHERE id_pelaku IN (${dalam})`, ...prm)).map(x => x.id_pelaku));
    const petugas = Object.fromEntries((await q.all(`SELECT id_pelaku, nama_mantri_penanggung_jawab m FROM rujukan
      WHERE id_pelaku IN (${dalam}) ORDER BY rowid`, ...prm)).map(x => [x.id_pelaku, x.m]));   // rujukan terakhir yang berlaku

    const item = rows.map(p => {
      const c = rantaiById[p.id_rantai];
      const v = hasil[p.id_pelaku];
      const h = p.sudah_dikunjungi && v ? hasilCocok(v.skor_kemiripan_nama, a) : null;
      return {
        id: p.id_pelaku, nama: p.nama_badan_usaha, rantai: c.id_rantai, rantaiNama: c.nama,
        jenis: infoLapisan(c)[p.lapisan].kode, lapisan: p.lapisan, alamat: p.alamat,
        wilayah: p.kabupaten_kota, provinsi: p.provinsi, unit: p.unit_bri_terdekat, lat: p.lat, lng: p.lng,
        skor: p.skor, alasan: alasanDidahulukan(p, maks[p.id_rantai + p.lapisan] || {}),
        sudah: !!p.sudah_dikunjungi, lewat: lewat.has(p.id_pelaku), waspada: waspada.has(p.id_pelaku),
        adaFoto: berfoto.has(p.id_pelaku),
        hasil: h, alasanTidakCocok: h === 'tidak_cocok' ? v.alasan_tidak_cocok : null,
        petugas: petugas[p.id_pelaku] || null, milikSaya: !petugas[p.id_pelaku] || petugas[p.id_pelaku] === u.nama,
        volume: p.volume_pembelian_ton, satuan: c.satuan_volume, frekuensi: p.frekuensi_pembelian,
        nilaiRp: p.nilai_pembelian_rp, lamaUsaha: p.lama_usaha,
      };
    });
    /* Yang belum didatangi di atas; di antaranya yang terlambat dikunjungi paling dulu, lalu menurut skor. */
    item.sort((x, y) => (x.sudah - y.sudah) || (y.lewat - x.lewat) || ((y.skor ?? -1) - (x.skor ?? -1)));
    await catatJejak(u, 'Kunjungan saya', item.map(x => x.id));

    const belum = item.filter(x => !x.sudah), sudah = item.filter(x => x.sudah), lw = item.filter(x => x.lewat);
    return {
      item, tenggat: a.tenggat_kunjungan, alasanTidakCocok: ALASAN_TIDAK_COCOK,
      petugasUnit: u.peran === 'KEPALA_UNIT' ? await petugasUnit(u.lingkup_unit) : null,
      perRantai: semua.map(c => ({ id: c.id_rantai, nama: c.nama, n: item.filter(x => x.rantai === c.id_rantai).length })).filter(x => x.n),
      insight: item.length === 0 ? 'Belum ada calon nasabah di wilayah unit Anda.'
        : (lw.length ? `${lw.length} calon nasabah sudah terlambat dikunjungi.` : `${belum.length} calon nasabah belum didatangi.`)
          + ' Mulai dari yang paling atas.',
      angka: [
        { nama: 'Belum didatangi', nilai: belum.length, satuan: `dari ${item.length} calon nasabah`, nada: 'perhatian' },
        { nama: 'Terlambat dikunjungi', nilai: lw.length, satuan: `lebih dari ${a.tenggat_kunjungan} hari`, nada: 'bahaya' },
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
    const sudah = isian.sudah === undefined ? !!p.sudah_dikunjungi : !!isian.sudah;
    if (isian.hasil) {
      wajib(u, 'C', 'penuh');
      if (!['cocok', 'tidak_cocok'].includes(isian.hasil)) throw new Error('Hasil harus cocok atau tidak cocok');
      if (!sudah) throw new Error('Tandai sudah didatangi dulu sebelum mengisi hasilnya');
      if (isian.hasil === 'tidak_cocok' && !isian.alasan) throw new Error('Hasil tidak cocok wajib disertai alasan');
      if (isian.hasil === 'tidak_cocok' && !ALASAN_TIDAK_COCOK.includes(isian.alasan)) throw new Error('Pilih salah satu alasan yang tersedia');
    }
    /* Foto bukti wajib setiap kali menandai "sudah didatangi" (keputusan Rafi, 16 Nov 2026).
       Kunjungan lama di data contoh yang sudah berstatus "sudah" tetap boleh diubah hasilnya. */
    if (isian.foto) periksaFoto(isian.foto);
    if (sudah && !p.sudah_dikunjungi && !isian.foto && !(await adaFoto(id)))
      throw new Error('Foto bukti kunjungan wajib dilampirkan');
    await q.run('UPDATE pelaku SET sudah_dikunjungi=? WHERE id_pelaku=?', sudah ? 1 : 0, id);
    if (sudah) await q.run('UPDATE rujukan SET tanggal_dikunjungi = COALESCE(tanggal_dikunjungi, ?) WHERE id_pelaku = ?', hariIni(), id);
    if (sudah && isian.foto) await q.run(`INSERT OR REPLACE INTO foto_kunjungan (id_pelaku, data, diambil, oleh) VALUES (?,?,?,?)`,
      id, isian.foto, new Date().toISOString(), u.nama);
    if (!sudah) await q.run('DELETE FROM foto_kunjungan WHERE id_pelaku = ?', id);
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
    return { id, sudah, hasil: isian.hasil || null, adaFoto: sudah && (!!isian.foto || await adaFoto(id)) };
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
    const { syarat, prm } = await syaratLapangan(u);
    const rows = await q.all(`SELECT p.id_pelaku, p.sudah_dikunjungi s, r.nama_mantri_penanggung_jawab m,
        r.tanggal_diterima_unit t, r.alasan_keluar k,
        EXISTS (SELECT 1 FROM foto_kunjungan f WHERE f.id_pelaku = p.id_pelaku) foto
      FROM pelaku p LEFT JOIN rujukan r ON r.rowid = (SELECT MAX(rowid) FROM rujukan WHERE id_pelaku = p.id_pelaku)
      WHERE p.id_pelaku IN (SELECT id_pelaku FROM pelaku WHERE ${syarat})`, ...prm);
    /* Satu calon nasabah bisa punya beberapa riwayat rujukan; yang dihitung hanya rujukan terakhirnya,
       supaya jumlah tugas + belum ditugaskan sama dengan jumlah calon nasabah di unit. */
    const tenggat = a.tenggat_kunjungan;
    const per = {};
    for (const x of rows) {
      const nama = (x.m || '').replace(' (contoh)', '');
      const b = per[nama] ||= { petugas: nama || 'Belum ditugaskan', ditugaskan: 0, sudah: 0, belum: 0, lewat: 0, tanpaFoto: 0 };
      b.ditugaskan++;
      if (x.s) b.sudah++; else b.belum++;
      if (x.s && !x.foto) b.tanpaFoto++;
      if (!x.s && x.t && !x.k && selisihHari(x.t) > tenggat) b.lewat++;
    }
    const baris = Object.entries(per).filter(([k]) => k).map(([, v]) => ({ ...v, porsi: pst(v.sudah, v.ditugaskan) }))
      .sort((x, y) => y.lewat - x.lewat || x.porsi - y.porsi);
    const tanpa = per[''] || null;
    const terberat = baris[0];
    return {
      baris, belumDitugaskan: tanpa ? tanpa.ditugaskan : 0, tenggat,
      insight: !baris.length ? 'Belum ada calon nasabah yang ditugaskan di unit ini.'
        : (terberat && terberat.lewat ? `${terberat.petugas.replace(' (contoh)', '')} paling perlu dibantu.` : 'Semua petugas sesuai tenggat.')
          + (tanpa && tanpa.ditugaskan ? ` ${tanpa.ditugaskan} calon nasabah belum punya petugas.` : ''),
      angka: [
        { nama: 'Tugas sudah didatangi', nilai: baris.reduce((s, b) => s + b.sudah, 0), satuan: `dari ${baris.reduce((s, b) => s + b.ditugaskan, 0)} tugas` },
        { nama: 'Terlambat dikunjungi', nilai: baris.reduce((s, b) => s + b.lewat, 0), satuan: `lebih dari ${tenggat} hari`, nada: 'bahaya' },
        { nama: 'Belum punya petugas', nilai: tanpa ? tanpa.ditugaskan : 0, satuan: 'calon nasabah', nada: 'perhatian' },
      ],
    };
  };

  /* Petugas yang bisa diberi tugas di satu unit: akun Mantri unit itu dan petugas yang sudah
     tercatat memegang rujukan di unit itu. */
  async function petugasUnit(unit) {
    const dari = await q.all(`SELECT nama FROM pengguna WHERE peran = 'MANTRI' AND lingkup_unit = ?
      UNION SELECT DISTINCT nama_mantri_penanggung_jawab FROM rujukan
      WHERE unit_penerima = ? AND nama_mantri_penanggung_jawab IS NOT NULL`, unit, unit);
    return [...new Set(dari.map(x => x.nama))].sort();
  }

  /* Kepala Unit membagi calon nasabah ke petugas (keputusan Rafi, audit putaran 2). Sebelumnya
     Rekap menyebut "belum ditugaskan" tetapi tidak ada yang bisa membaginya. */
  fn.tugaskan = async (u, id, petugas) => {
    if (u.peran !== 'KEPALA_UNIT') throw new Error('Hanya Kepala Unit yang membagi tugas kunjungan');
    const { syarat, prm } = await syaratLapangan(u);
    const p = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND ${syarat}`, id, ...prm);
    if (!p) throw new Error('Calon nasabah ini di luar wilayah Anda');
    const daftar = await petugasUnit(u.lingkup_unit);
    if (!daftar.includes(petugas)) throw new Error('Petugas tidak dikenal di unit ini');
    const r = await q.get('SELECT id_rujukan FROM rujukan WHERE id_pelaku = ? ORDER BY rowid DESC LIMIT 1', id);
    if (r) {
      await q.run(`UPDATE rujukan SET nama_mantri_penanggung_jawab = ?, unit_penerima = ?,
        tanggal_diterima_unit = COALESCE(tanggal_diterima_unit, ?) WHERE id_rujukan = ?`, petugas, u.lingkup_unit, hariIni(), r.id_rujukan);
    } else {
      const idr = 'R-T-' + String(acakToken()).replace(/-/g, '').slice(0, 10);
      await q.run(`INSERT INTO rujukan (id_rujukan,id_pelaku,unit_penerima,nama_mantri_penanggung_jawab,tanggal_dirujuk,tanggal_diterima_unit)
        VALUES (?,?,?,?,?,?)`, idr, id, u.lingkup_unit, petugas, hariIni(), hariIni());
    }
    await catatJejak(u, 'Kunjungan · bagi tugas', [id]);
    return { id, petugas };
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
        AND tanggal_diterima_unit IS NOT NULL AND alasan_keluar IS NULL
        AND julianday(date('now')) - julianday(tanggal_diterima_unit) > ?`, ...prm, a.tenggat_kunjungan))
      .map(x => x.id_pelaku));

    const sudah = rows.filter(p => p.sudah_dikunjungi);
    const utama = rows.filter(p => p.skor !== null && p.skor >= a.prioritas_hijau);

    const perRantai = semua.map(c => {
      const d = rows.filter(p => p.id_rantai === c.id_rantai);
      const k = d.filter(p => p.sudah_dikunjungi).length;
      return {
        id: c.id_rantai, nama: c.nama, sektor: c.sektor, anchor: c.anchor,
        status_data: c.status_data, label_status: LABEL_STATUS_DATA[c.status_data],
        terpetakan: d.length, didatangi: k, belum: d.length - k, porsi_belum: pst(d.length - k, d.length),
        lewat: d.filter(p => lewat.has(p.id_pelaku)).length,
        utama: d.filter(p => p.skor !== null && p.skor >= a.prioritas_hijau).length,
        provinsi: new Set(d.map(p => p.provinsi)).size,
      };
    });

    const daerahMap = new Map();
    for (const p of rows) {
      const kunci = p.kabupaten_kota + '|' + p.provinsi;
      const m = daerahMap.get(kunci) || { kabupaten: p.kabupaten_kota, provinsi: p.provinsi, n: 0, k: 0, lewat: 0, rantai: new Set() };
      m.n++; if (p.sudah_dikunjungi) m.k++; if (lewat.has(p.id_pelaku)) m.lewat++; m.rantai.add(p.id_rantai);
      daerahMap.set(kunci, m);
    }
    /* Daerah dengan kurang dari delapan calon nasabah tidak diperingkat: satu atau dua
       pelaku belum didatangi sudah cukup membuatnya tampak paling buruk. */
    const perDaerah = [...daerahMap.values()]
      .map(m => ({ kabupaten: m.kabupaten, provinsi: m.provinsi, terpetakan: m.n, didatangi: m.k,
                   belum: m.n - m.k, porsi_belum: pst(m.n - m.k, m.n), lewat: m.lewat, rantai: m.rantai.size }))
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
          + (terburukR && terburukD ? ` dan ${terburukD.kabupaten.replace(/^Kabupaten /, 'Kab. ')}.` : terburukR ? '.' : ''),
      angka: [
        { nama: 'Calon nasabah', nilai: rows.length, satuan: `di ${perRantai.filter(r => r.terpetakan).length} rantai, ${jumlahProvinsi} provinsi` },
        { nama: 'Belum didatangi', nilai: rows.length - sudah.length, satuan: `${angkaID(pst(rows.length - sudah.length, rows.length))}% dari seluruhnya`, nada: 'perhatian' },
        { nama: 'Layak didahulukan', nilai: utama.length, satuan: 'belanja besar dan rutin' },
        { nama: 'Terlambat dikunjungi', nilai: lewat.size, satuan: `belum didatangi > ${a.tenggat_kunjungan} hari`, nada: 'bahaya' },
      ],
      corong: [
        { tahap: 'Terdata', nilai: rows.length, keadaan: 'contoh' },
        { tahap: 'Sudah didatangi', nilai: sudah.length, keadaan: 'contoh' },
        { tahap: 'Terbukti jaringan anchor', nilai: sudah.filter(p => cocok.has(p.id_pelaku)).length, keadaan: 'contoh' },
        { tahap: 'Buka rekening', nilai: null, keadaan: 'tunggu', alasan: 'status rekening ada di sistem bank' },
        { tahap: 'Jadi debitur', nilai: null, keadaan: 'tunggu', alasan: 'status kredit ada di sistem bank' },
      ],
      perRantai, perDaerah: perDaerah.slice(0, 8), jumlahDaerah: perDaerah.length,
      tenggat: a.tenggat_kunjungan,
      titik: [...mentah.filter(p => p.lapisan === 'L0'), ...rows].filter(p => p.lat).map(p => ({
        ...(penuh ? { id: p.id_pelaku, nama: p.nama_badan_usaha } : {}),
        rantai: p.id_rantai, lapisan: p.lapisan, lat: p.lat, lng: p.lng,
        sudah: !!p.sudah_dikunjungi, lewat: lewat.has(p.id_pelaku),
        wilayah: p.kabupaten_kota, provinsi: p.provinsi,
      })),
    };
  };

  /* ---------- Layar 0 · Ringkasan ---------- */
  fn.ringkasan = async (u) => {
    const a = await atur();
    const { rantai, IL, L } = await konteks(u);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n, SUM(volume_pembelian_ton) ton, SUM(sudah_dikunjungi) kunjung
      FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);
    const perLapisan = LAPISAN.map(l => {
      const h = hitung.find(x => x.lapisan === l);
      return {
        lapisan: l, ...IL[l], jumlah: h?.n ?? 0,
        volume_ton: h?.ton ?? null, dikunjungi: h?.kunjung ?? 0,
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
      { modul: 'A', nama: 'Peta ekosistem', akses: bisa(u, 'A'), nilai: cakupan, satuan: '% cakupan pemetaan',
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
        { nama: 'Cakupan pemetaan', nilai: cakupan, satuan: '%', lampu: lampu(cakupan, a.cakupan_hijau, a.cakupan_kuning),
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
    return {
      pelaku: pp,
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
        AND tanggal_diterima_unit IS NOT NULL AND alasan_keluar IS NULL
        AND julianday(date('now')) - julianday(tanggal_diterima_unit) > ?`, ...L.params, a.tenggat_kunjungan)).map(x => x.id_pelaku));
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
      tingkat, perKantor, perLapisan,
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
        { nama: 'Belum didatangi', nilai: belum.length, satuan: 'calon nasabah', nada: 'perhatian' },
        { nama: 'Kantor BRI', nilai: perKantor.length, satuan: 'kantor BRI' },
      ],
      pilihan: { wilayah: semuaWilayah, kantor: semuaKantor, lapisan: LAPISAN.filter(l => l !== 'L0').map(l => ({ kode: l, ...IL[l] })) },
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
      alasanTersedia: ALASAN_TIDAK_COCOK,
      bolehPutus: tingkat === 'penuh' && ['PRINCIPAL', 'RM_CB', 'KEPALA_UNIT', 'MANTRI', 'ADMIN'].includes(u.peran),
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
  const BOLEH_MEMUTUS = ['PRINCIPAL', 'RM_CB', 'KEPALA_UNIT', 'MANTRI', 'ADMIN'];
  fn.putusValidasi = async (u, id, putusan, alasan) => {
    wajib(u, 'C', 'penuh');
    if (!BOLEH_MEMUTUS.includes(u.peran)) throw new Error(`${NAMA_PERAN[u.peran]} hanya melihat antrean pencocokan, tidak memutuskannya`);
    if (!['cocok', 'tidak_cocok'].includes(putusan)) throw new Error('Putusan harus cocok atau tidak cocok');
    if (putusan === 'tidak_cocok' && !alasan) throw new Error('Putusan tidak cocok wajib disertai alasan');
    if (putusan === 'tidak_cocok' && !ALASAN_TIDAK_COCOK.includes(alasan)) throw new Error('Pilih salah satu alasan yang tersedia');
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

    const bersinyal = new Set(sinyal.filter(s => s.id_pelaku).map(s => s.id_pelaku)).size;
    const hasil = {
      tingkat, perLapisan, komponen,
      rantai: { id: rantai.id_rantai, nama: rantai.nama },
      insight: bersinyal ? `${bersinyal} usaha perlu diwaspadai, menurut catatan lapangan.` : 'Tidak ada usaha dengan catatan lapangan.',
      indeks: { nilai: null, keadaan: 'tunggu', lampu: 'tunggu', ambang: { hijau: a.berantai_hijau, kuning: a.berantai_kuning } },
      tekananLuar: await indikator(),
      konsentrasi: { nilai: null, keadaan: 'tunggu', alasan: 'butuh data pinjaman per distributor dari sistem bank' },
      pita: await pita({ sinyal_lapangan: 'contoh', indikator_publik: 'contoh', tunggakan: 'tunggu', eksposur: 'tunggu' }, L),
    };

    if (tingkat === 'penuh' || DAFTAR_SINYAL_UNIT.includes(u.peran)) {
      hasil.daftarPantau = sinyal.filter(s => s.id_pelaku).map(s => ({
        id_pelaku: s.id_pelaku, nama: s.nama_badan_usaha, lapisan: s.lapisan,
        kode_lapisan: IL[s.lapisan]?.kode, wilayah: s.kabupaten_kota,
        kantor: s.kantor_penanganan, jenis: s.jenis, sejak: s.aktif_sejak,
        keterangan: s.keterangan, sumber: s.sumber,
      }));
      await catatJejak(u, 'E · Risiko', hasil.daftarPantau.map(d => d.id_pelaku));
    }
    return hasil;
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
