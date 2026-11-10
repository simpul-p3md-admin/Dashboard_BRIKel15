/* Seluruh fungsi API. Kontrak: POST /api {fn, args, token} -> {ok:true,hasil} | {ok:false,error}
   Hak akses dipasang di lapisan kueri (brief 8.3 butir 4 & 5), bukan di tampilan.
   Basis data dipakai lewat adapter `q` (node:sqlite di lokal, D1 di Cloudflare). */

/* ---------- matriks hak akses (brief 8.2) — usulan tim, belum ditinjau kepatuhan ---------- */
export const AKSES = {
  PRINCIPAL:   { A: 'penuh', B: 'agregat', C: 'penuh',   D: 'tidak',   E: 'tidak' },
  RM_CB:       { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'agregat', E: 'penuh' },
  RO:          { A: 'penuh', B: 'penuh',   C: 'agregat', D: 'agregat', E: 'penuh' },
  KEPALA_UNIT: { A: 'penuh', B: 'penuh',   C: 'agregat', D: 'tidak',   E: 'agregat' },
  MANTRI:      { A: 'penuh', B: 'penuh',   C: 'tidak',   D: 'tidak',   E: 'agregat' },
  RISK:        { A: 'agregat', B: 'agregat', C: 'penuh', D: 'penuh',   E: 'penuh' },
  ADMIN:       { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'penuh',   E: 'penuh' },
};
/* Kepala Unit dan Mantri: agregat + daftar pelaku bersinyal di lingkupnya (brief 8.2). */
const DAFTAR_SINYAL_UNIT = ['KEPALA_UNIT', 'MANTRI'];

const LAPISAN = ['L0', 'L1', 'L2', 'L3'];
const TAHAP = ['dirujuk', 'diterima_unit', 'dikunjungi', 'rekening_dibuka', 'debitur'];
const LABEL_TAHAP = {
  dirujuk: 'Dirujuk', diterima_unit: 'Diterima unit', dikunjungi: 'Dikunjungi',
  rekening_dibuka: 'Rekening dibuka', debitur: 'Debitur', keluar: 'Keluar',
};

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
  /* ---------- pengaturan ---------- */
  const semuaPengaturan = () => q.all('SELECT * FROM pengaturan ORDER BY kelompok, kunci');
  const atur = async () => Object.fromEntries((await semuaPengaturan()).map(p => [p.kunci, parseFloat(p.nilai)]));

  /* ---------- sesi ---------- */
  async function pengguna(token) {
    if (!token) throw new Error('Belum masuk');
    const u = await q.get(`SELECT p.* FROM sesi s JOIN pengguna p ON p.id_pengguna=s.id_pengguna WHERE s.token=?`, token);
    if (!u) throw new Error('Sesi berakhir, silakan masuk lagi');
    return u;
  }
  const bisa = (u, modul) => AKSES[u.peran]?.[modul] || 'tidak';
  function wajib(u, modul, tingkat = 'agregat') {
    const p = bisa(u, modul);
    if (p === 'tidak') throw new Error(`Peran ${u.peran} tidak berhak membuka modul ${modul}`);
    if (tingkat === 'penuh' && p !== 'penuh') throw new Error(`Peran ${u.peran} hanya berhak melihat agregat modul ${modul}`);
    return p;
  }

  /* ---------- pembatasan baris: subkueri, bukan daftar id ----------
     Dipasang di dalam SQL supaya tidak ada endpoint yang mengembalikan data lintas wilayah
     lalu disaring di peramban (brief 8.3 butir 4). Rantai dibatasi empat lapisan L0–L3
     sesuai model data; kalau nanti ada lapisan kelima, join di PRINCIPAL harus ditambah. */
  function lingkup(u) {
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
        if (!w.length) return { sql: "SELECT id_pelaku FROM pelaku WHERE 1=0", params: [] };
        return { sql: `SELECT id_pelaku FROM pelaku WHERE kabupaten_kota IN (${w.map(() => '?').join(',')})`, params: w };
      }
      case 'KEPALA_UNIT':
        return { sql: 'SELECT id_pelaku FROM pelaku WHERE unit_bri_terdekat = ?', params: [u.lingkup_unit] };
      case 'MANTRI':
        return { sql: 'SELECT id_pelaku FROM rujukan WHERE nama_mantri_penanggung_jawab = ?', params: [u.nama] };
      default:
        return { sql: 'SELECT id_pelaku FROM pelaku WHERE 1=0', params: [] };
    }
  }

  const catatJejak = (u, layar, ids) =>
    q.run('INSERT INTO jejak_akses (waktu,pengguna,peran,layar,id_pelaku_terlihat,jumlah) VALUES (?,?,?,?,?,?)',
      new Date().toISOString(), u.nama, u.peran, layar, ids.slice(0, 40).join(','), ids.length);

  /* ---------- turunan Modul B (brief 5.1) ---------- */
  function tahapDari(r) {
    if (r.alasan_keluar) return 'keluar';
    if (r.tanggal_jadi_debitur) return 'debitur';
    if (r.tanggal_rekening_dibuka) return 'rekening_dibuka';
    if (r.tanggal_dikunjungi) return 'dikunjungi';
    if (r.tanggal_diterima_unit) return 'diterima_unit';
    return 'dirujuk';
  }
  async function rujukanTerlihat(L) {
    const rows = await q.all(`SELECT r.*, p.nama_badan_usaha, p.lapisan, p.kabupaten_kota, p.alamat, p.status_nasabah_bri
      FROM rujukan r JOIN pelaku p ON p.id_pelaku = r.id_pelaku
      WHERE r.id_pelaku IN (${L.sql}) ORDER BY r.tanggal_dirujuk`, ...L.params);
    return rows.map(r => ({ ...r, status_pipeline: tahapDari(r), hari_sejak_rujukan: selisihHari(r.tanggal_dirujuk) }));
  }

  function metrikPipeline(rows, a) {
    const dirujuk = rows.length;
    const dikunjungi = rows.filter(r => r.tanggal_dikunjungi).length;
    const rekening = rows.filter(r => r.tanggal_rekening_dibuka).length;
    const debitur = rows.filter(r => r.tanggal_jadi_debitur).length;
    const belum = rows.filter(r => !r.tanggal_dikunjungi && !r.alasan_keluar);
    const umurRata = belum.length ? Math.round(belum.reduce((s, r) => s + r.hari_sejak_rujukan, 0) / belum.length) : null;
    const mangkrak = rows.filter(r => r.status_pipeline === 'dirujuk' && r.hari_sejak_rujukan > a.batas_mangkrak).length;
    return {
      funnel: [
        { tahap: 'dirujuk', label: 'Dirujuk', jumlah: dirujuk },
        { tahap: 'diterima_unit', label: 'Diterima unit', jumlah: rows.filter(r => r.tanggal_diterima_unit).length },
        { tahap: 'dikunjungi', label: 'Dikunjungi', jumlah: dikunjungi },
        { tahap: 'rekening_dibuka', label: 'Rekening dibuka', jumlah: rekening },
        { tahap: 'debitur', label: 'Debitur', jumlah: debitur },
      ],
      keluar: rows.filter(r => r.status_pipeline === 'keluar').length,
      metrik: [
        { nama: 'Konversi rujukan → kunjungan', nilai: pst(dikunjungi, dirujuk), satuan: '%',
          lampu: lampu(pst(dikunjungi, dirujuk), a.konversi_kunjungan_hijau, a.konversi_kunjungan_kuning) },
        { nama: 'Konversi kunjungan → rekening', nilai: pst(rekening, dikunjungi), satuan: '%',
          lampu: lampu(pst(rekening, dikunjungi), a.konversi_rekening_hijau, a.konversi_rekening_kuning) },
        { nama: 'Konversi rekening → debitur', nilai: pst(debitur, rekening), satuan: '%',
          lampu: lampu(pst(debitur, rekening), a.konversi_debitur_hijau, a.konversi_debitur_kuning) },
        { nama: 'Umur rujukan tertunggak', nilai: umurRata, satuan: 'hari', lampu: lampu(umurRata, 10, 20, 'turun') },
        { nama: 'Rujukan mangkrak', nilai: mangkrak, satuan: 'rujukan', lampu: lampu(mangkrak, 0, 5, 'turun') },
      ],
    };
  }

  const hasilCocok = (skor, a) => skor >= a.ambang_cocok ? 'cocok' : skor >= a.ambang_tinjau ? 'perlu_ditinjau' : 'tidak_cocok';

  /* ---------- pita status data tiap layar ---------- */
  async function pita(blok, L) {
    const nilai = Object.values(blok);
    const b = L ? await q.get(`SELECT MAX(tanggal_pembaruan_data) t FROM pelaku WHERE id_pelaku IN (${L.sql})`, ...L.params) : null;
    return { terisi: nilai.filter(k => k !== 'tunggu').length, total: nilai.length, pembaruan: b?.t ?? null, blok };
  }

  const indikator = () => q.all('SELECT * FROM indikator_publik ORDER BY kode');
  const perLapisanDari = (rows) => LAPISAN.map(l => ({ lapisan: l, jumlah: rows.filter(p => p.lapisan === l).length }));

  /* ================= fungsi API ================= */
  const fn = {};

  fn.versi = async () => ({ versi: '1.1.0', nama: 'Dashboard Pengawalan Pipeline', mode: 'prototipe' });

  fn.masuk = async (_u, pin) => {
    const p = await q.get('SELECT * FROM pengguna WHERE pin = ?', String(pin || '').trim());
    if (!p) throw new Error('PIN tidak dikenali');
    const token = acakToken();
    await q.run('INSERT INTO sesi (token,id_pengguna,dibuat) VALUES (?,?,?)', token, p.id_pengguna, new Date().toISOString());
    return { token, saya: await fn.saya(p) };
  };
  fn.masuk.tanpaToken = true;

  /* Daftar PIN hanya boleh tampil saat dijalankan di localhost (lihat worker/server). */
  fn.daftarPin = async () => q.all('SELECT nama,jabatan,peran,pin FROM pengguna ORDER BY rowid');
  fn.daftarPin.tanpaToken = true;
  fn.daftarPin.hanyaLokal = true;

  fn.keluar = async (u, token) => { await q.run('DELETE FROM sesi WHERE token = ?', token); return true; };

  fn.saya = async (u) => {
    const L = lingkup(u);
    const n = await q.get(`SELECT COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql})`, ...L.params);
    return {
      nama: u.nama, jabatan: u.jabatan, peran: u.peran,
      lingkup: u.peran === 'RO' ? (u.lingkup_wilayah || '').split('|').join(', ')
        : u.peran === 'KEPALA_UNIT' || u.peran === 'MANTRI' ? u.lingkup_unit
        : u.peran === 'PRINCIPAL' ? 'Rantai sendiri' : 'Seluruh rantai',
      akses: AKSES[u.peran],
      jumlahPelaku: n?.n ?? 0,
    };
  };

  /* ---------- Layar 0 · Ringkasan ---------- */
  fn.ringkasan = async (u) => {
    const a = await atur();
    const L = lingkup(u);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);
    const perLapisan = LAPISAN.map(l => ({ lapisan: l, jumlah: hitung.find(x => x.lapisan === l)?.n ?? 0 }));
    const total = perLapisan.reduce((s, x) => s + x.jumlah, 0);

    const rows = await rujukanTerlihat(L);
    const aktif = rows.filter(r => !['debitur', 'keluar'].includes(r.status_pipeline)).length;
    const mp = metrikPipeline(rows, a);

    const cakupan = pst(total, a.pelaku_didaftarkan_principal);
    const v = await q.all(`SELECT skor_kemiripan_nama FROM validasi WHERE id_pelaku IN (${L.sql})`, ...L.params);
    const cocok = v.filter(x => hasilCocok(x.skor_kemiripan_nama, a) === 'cocok').length;
    const porsiCocok = v.length ? pst(cocok, v.length) : null;

    const lampuModul = [
      { modul: 'A', nama: 'Peta ekosistem', akses: bisa(u, 'A'), nilai: cakupan, satuan: '% cakupan pemetaan',
        lampu: lampu(cakupan, a.cakupan_hijau, a.cakupan_kuning), keadaan: 'contoh' },
      { modul: 'B', nama: 'Pipeline', akses: bisa(u, 'B'), nilai: mp.metrik[0].nilai, satuan: '% rujukan dikunjungi',
        lampu: mp.metrik[0].lampu, keadaan: 'contoh' },
      { modul: 'C', nama: 'Validasi', akses: bisa(u, 'C'), nilai: porsiCocok, satuan: '% klaim cocok',
        lampu: lampu(porsiCocok, 80, 60), keadaan: 'contoh' },
      { modul: 'D', nama: 'Kebocoran', akses: bisa(u, 'D'), nilai: null, satuan: 'porsi kanal BRI', lampu: 'tunggu', keadaan: 'tunggu' },
      { modul: 'E', nama: 'Risiko', akses: bisa(u, 'E'), nilai: null, satuan: 'indeks berantai', lampu: 'tunggu', keadaan: 'tunggu' },
    ].filter(x => x.akses !== 'tidak');

    return {
      perLapisan, kedalaman: perLapisan.filter(x => x.jumlah > 0).length, rujukanAktif: aktif,
      totalPelaku: total, didaftarkan: a.pelaku_didaftarkan_principal, cakupan, lampuModul,
      indikator: (await indikator()).slice(0, 3),
      pita: await pita({ rantai: 'contoh', pipeline: 'contoh', validasi: 'contoh', kebocoran: 'tunggu', indikator: 'contoh' }, L),
    };
  };

  /* ---------- Layar A · Peta Ekosistem ---------- */
  fn.peta = async (u) => {
    const tingkat = wajib(u, 'A');
    const a = await atur();
    const L = lingkup(u);
    const rows = await q.all(`SELECT * FROM pelaku WHERE id_pelaku IN (${L.sql}) ORDER BY lapisan, nama_badan_usaha`, ...L.params);
    if (tingkat === 'penuh') await catatJejak(u, 'A · Peta Ekosistem', rows.map(p => p.id_pelaku));

    const titik = rows.filter(p => p.lat).map(p => tingkat === 'penuh'
      ? { id: p.id_pelaku, lapisan: p.lapisan, nama: p.nama_badan_usaha, wilayah: p.kabupaten_kota, lat: p.lat, lng: p.lng, status: p.status_nasabah_bri }
      : { lapisan: p.lapisan, wilayah: p.kabupaten_kota, lat: p.lat, lng: p.lng });

    const perLapisan = perLapisanDari(rows);
    const l2 = rows.filter(p => p.lapisan === 'L2').length;
    const l3 = rows.filter(p => p.lapisan === 'L3').length;
    const cakupan = pst(rows.length, a.pelaku_didaftarkan_principal);
    const segar = rows.length ? Math.round(rows.reduce((s, p) => s + selisihHari(p.tanggal_pembaruan_data), 0) / rows.length) : null;
    const perWilayah = Object.entries(rows.reduce((m, p) => (m[p.kabupaten_kota] = (m[p.kabupaten_kota] || 0) + 1, m), {}))
      .map(([wilayah, jumlah]) => ({ wilayah, jumlah })).sort((x, y) => y.jumlah - x.jumlah);

    return {
      tingkat, titik, perLapisan, perWilayah,
      pohon: tingkat === 'penuh'
        ? rows.map(p => ({ id: p.id_pelaku, induk: p.induk_pelaku, lapisan: p.lapisan, nama: p.nama_badan_usaha, wilayah: p.kabupaten_kota }))
        : null,
      metrik: [
        { nama: 'Cakupan pemetaan', nilai: cakupan, satuan: '%', lampu: lampu(cakupan, a.cakupan_hijau, a.cakupan_kuning),
          catatan: `${rows.length} terpetakan dari ${a.pelaku_didaftarkan_principal} didaftarkan principal` },
        { nama: 'Kedalaman rantai', nilai: perLapisan.filter(x => x.jumlah > 0).length, satuan: 'lapisan',
          lampu: lampu(perLapisan.filter(x => x.jumlah > 0).length, 4, 3), catatan: 'L0 sampai L3' },
        { nama: 'Kesegaran data', nilai: segar, satuan: 'hari',
          lampu: lampu(segar, a.kesegaran_hijau, a.kesegaran_kuning, 'turun'), catatan: 'rata-rata hari sejak pembaruan terakhir' },
        { nama: 'Rasio L3 per L2', nilai: l2 ? Math.round((l3 / l2) * 10) / 10 : null, satuan: 'kios', lampu: 'netral',
          catatan: `${l3} kios di bawah ${l2} cabang` },
      ],
      pita: await pita({ identitas: tingkat === 'penuh' ? 'contoh' : 'agregat', lokasi: 'contoh', hubungan: 'contoh', status_nasabah: 'tunggu' }, L),
    };
  };

  fn.pelaku = async (u, id) => {
    wajib(u, 'A', 'penuh');
    const L = lingkup(u);
    const p = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${L.sql})`, id, ...L.params);
    if (!p) throw new Error('Pelaku di luar lingkup peran Anda');
    await catatJejak(u, 'A · Kartu pelaku', [id]);
    return {
      pelaku: { ...p, umur_data: selisihHari(p.tanggal_pembaruan_data) },
      induk: p.induk_pelaku ? await q.get('SELECT id_pelaku,nama_badan_usaha,lapisan FROM pelaku WHERE id_pelaku=?', p.induk_pelaku) : null,
      anak: await q.all('SELECT id_pelaku,nama_badan_usaha,lapisan FROM pelaku WHERE induk_pelaku=?', id),
      rujukan: await (async () => {
        const r = await q.get('SELECT * FROM rujukan WHERE id_pelaku=?', id);
        return r ? { ...r, status_pipeline: tahapDari(r), hari_sejak_rujukan: selisihHari(r.tanggal_dirujuk) } : null;
      })(),
      validasi: bisa(u, 'C') === 'penuh'
        ? await q.get('SELECT * FROM validasi WHERE id_pelaku=? ORDER BY tanggal_validasi DESC LIMIT 1', id) : null,
      sinyal: bisa(u, 'E') !== 'tidak' ? await q.all('SELECT * FROM sinyal_risiko WHERE id_pelaku=?', id) : [],
    };
  };

  /* ---------- Layar B · Pipeline ---------- */
  fn.pipeline = async (u, saring = {}) => {
    const tingkat = wajib(u, 'B');
    const a = await atur();
    const L = lingkup(u);
    let rows = await rujukanTerlihat(L);
    if (saring.wilayah) rows = rows.filter(r => r.kabupaten_kota === saring.wilayah);
    if (saring.tahap) rows = rows.filter(r => r.status_pipeline === saring.tahap);
    const mp = metrikPipeline(rows, a);

    const ember = [[0, 5], [6, 10], [11, 20], [21, 30], [31, 9999]];
    const belum = rows.filter(r => !r.tanggal_dikunjungi && !r.alasan_keluar);
    const histogram = ember.map(([x, y]) => ({
      label: y === 9999 ? '>30' : `${x}–${y}`,
      jumlah: belum.filter(r => r.hari_sejak_rujukan >= x && r.hari_sejak_rujukan <= y).length,
      lewat: x > a.tenggat_kunjungan,
    }));

    const hasil = {
      tingkat, ...mp, histogram, tenggat: a.tenggat_kunjungan, batasMangkrak: a.batas_mangkrak,
      wilayahTersedia: [...new Set(rows.map(r => r.kabupaten_kota))].sort(),
      perWilayah: Object.values(rows.reduce((m, r) => {
        const k = r.kabupaten_kota;
        m[k] ||= { wilayah: k, dirujuk: 0, dikunjungi: 0, rekening: 0, debitur: 0, mangkrak: 0 };
        m[k].dirujuk++;
        if (r.tanggal_dikunjungi) m[k].dikunjungi++;
        if (r.tanggal_rekening_dibuka) m[k].rekening++;
        if (r.tanggal_jadi_debitur) m[k].debitur++;
        if (r.status_pipeline === 'dirujuk' && r.hari_sejak_rujukan > a.batas_mangkrak) m[k].mangkrak++;
        return m;
      }, {})).sort((x, y) => y.dirujuk - x.dirujuk),
      pita: await pita({ rujukan: 'contoh', kunjungan: 'contoh', rekening: 'tunggu', plafon: 'tunggu' }, L),
    };

    if (tingkat === 'penuh') {
      await catatJejak(u, 'B · Pipeline', rows.map(r => r.id_pelaku));
      const ringkas = (r) => ({
        id_rujukan: r.id_rujukan, id_pelaku: r.id_pelaku, nama: r.nama_badan_usaha, lapisan: r.lapisan,
        wilayah: r.kabupaten_kota, unit: r.unit_penerima, mantri: r.nama_mantri_penanggung_jawab,
        tahap: r.status_pipeline, label_tahap: LABEL_TAHAP[r.status_pipeline], umur: r.hari_sejak_rujukan,
        lewat_tenggat: !r.tanggal_dikunjungi && !r.alasan_keluar && r.hari_sejak_rujukan > a.tenggat_kunjungan,
        alamat: r.alamat,
      });
      hasil.tugas = rows.filter(r => ['dirujuk', 'diterima_unit'].includes(r.status_pipeline))
        .sort((x, y) => y.hari_sejak_rujukan - x.hari_sejak_rujukan).map(ringkas);
      hasil.mangkrakDaftar = rows.filter(r => r.status_pipeline === 'dirujuk' && r.hari_sejak_rujukan > a.batas_mangkrak)
        .sort((x, y) => y.hari_sejak_rujukan - x.hari_sejak_rujukan).map(ringkas);
      hasil.semua = rows.map(ringkas);
    }
    return hasil;
  };

  async function ambilRujukan(u, id) {
    const L = lingkup(u);
    const r = await q.get(`SELECT r.*, p.nama_badan_usaha, p.lapisan, p.alamat, p.kabupaten_kota
      FROM rujukan r JOIN pelaku p ON p.id_pelaku = r.id_pelaku
      WHERE r.id_rujukan = ? AND r.id_pelaku IN (${L.sql})`, id, ...L.params);
    if (!r) throw new Error('Rujukan di luar lingkup peran Anda');
    return r;
  }

  fn.rujukanDetail = async (u, id) => {
    wajib(u, 'B', 'penuh');
    const r = await ambilRujukan(u, id);
    await catatJejak(u, 'B · Detail rujukan', [r.id_pelaku]);
    const riwayat = await q.all('SELECT * FROM riwayat_tahap WHERE id_rujukan=? ORDER BY waktu', id);
    return {
      ...r, status_pipeline: tahapDari(r), hari_sejak_rujukan: selisihHari(r.tanggal_dirujuk),
      label_tahap: LABEL_TAHAP[tahapDari(r)],
      kunjungan: await q.all('SELECT * FROM kunjungan WHERE id_rujukan=? ORDER BY tanggal DESC', id),
      riwayat: riwayat.map(x => ({ ...x, label: LABEL_TAHAP[x.ke] || x.ke })),
      tahapTersedia: TAHAP.map(t => ({ kode: t, label: LABEL_TAHAP[t] })),
    };
  };

  /* Tahap mundur dicatat sebagai kejadian baru, riwayat tidak dihapus (brief 5.1). */
  fn.ubahTahap = async (u, id, ke, catatan) => {
    wajib(u, 'B', 'penuh');
    const r = await ambilRujukan(u, id);
    if (['rekening_dibuka', 'debitur'].includes(ke))
      throw new Error('Tahap ini bersumber dari sistem bank dan belum bisa diisi di prototipe');
    const dari = tahapDari(r);
    const t = hariIni();
    if (ke === 'keluar') {
      await q.run('UPDATE rujukan SET alasan_keluar=? WHERE id_rujukan=?', catatan === 'tidak_layak' ? 'tidak_layak' : 'menolak', id);
    } else if (ke === 'diterima_unit') {
      await q.run('UPDATE rujukan SET tanggal_diterima_unit=? WHERE id_rujukan=?', t, id);
    } else if (ke === 'dikunjungi') {
      await q.run('UPDATE rujukan SET tanggal_dikunjungi=?, tanggal_diterima_unit=COALESCE(tanggal_diterima_unit,?) WHERE id_rujukan=?', t, t, id);
    } else if (ke === 'dirujuk') {
      await q.run('UPDATE rujukan SET tanggal_diterima_unit=NULL, tanggal_dikunjungi=NULL, alasan_keluar=NULL WHERE id_rujukan=?', id);
    } else {
      throw new Error('Tahap tidak dikenali');
    }
    await q.run('INSERT INTO riwayat_tahap (id_rujukan,dari,ke,waktu,oleh,catatan) VALUES (?,?,?,?,?,?)',
      id, dari, ke, new Date().toISOString(), u.nama, catatan || null);
    return fn.rujukanDetail(u, id);
  };

  fn.tambahKunjungan = async (u, id, isi = {}) => {
    wajib(u, 'B', 'penuh');
    const r = await ambilRujukan(u, id);
    const tgl = isi.tanggal || hariIni();
    const hasil = isi.hasil || 'bertemu_pemilik';
    await q.run('INSERT INTO kunjungan (id_rujukan,tanggal,oleh,hasil_kunjungan,catatan,catatan_lapangan_risiko) VALUES (?,?,?,?,?,?)',
      id, tgl, u.nama, hasil, isi.catatan || null, isi.risiko || null);
    // tanggal_dikunjungi diisi dari kunjungan pertama yang berhasil (brief 4.3)
    if (['bertemu_pemilik', 'bertemu_pegawai'].includes(hasil) && !r.tanggal_dikunjungi) {
      await q.run('UPDATE rujukan SET tanggal_dikunjungi=?, tanggal_diterima_unit=COALESCE(tanggal_diterima_unit,?) WHERE id_rujukan=?', tgl, tgl, id);
      await q.run('INSERT INTO riwayat_tahap (id_rujukan,dari,ke,waktu,oleh,catatan) VALUES (?,?,?,?,?,?)',
        id, tahapDari(r), 'dikunjungi', new Date().toISOString(), u.nama, 'dari catatan kunjungan');
    }
    if (isi.risiko)
      await q.run('INSERT INTO sinyal_risiko (id_pelaku,jenis,aktif_sejak,sumber,keterangan) VALUES (?,?,?,?,?)',
        r.id_pelaku, 'catatan_lapangan', tgl, 'publik', isi.risiko);
    return fn.rujukanDetail(u, id);
  };

  /* ---------- Layar C · Validasi ---------- */
  fn.validasi = async (u) => {
    const tingkat = wajib(u, 'C');
    const a = await atur();
    const L = lingkup(u);
    const rows = await q.all(`SELECT v.*, p.nama_badan_usaha, p.lapisan, p.kabupaten_kota
      FROM validasi v JOIN pelaku p ON p.id_pelaku = v.id_pelaku
      WHERE v.id_pelaku IN (${L.sql}) ORDER BY v.skor_kemiripan_nama`, ...L.params);
    const dengan = rows.map(v => ({ ...v, hasil: hasilCocok(v.skor_kemiripan_nama, a) }));
    const daftar = await q.get('SELECT MAX(berlaku_sejak) t, COUNT(*) n FROM daftar_resmi_principal');

    const hasil = {
      tingkat, total: dengan.length,
      hitung: ['cocok', 'perlu_ditinjau', 'tidak_cocok'].map(h => ({ hasil: h, jumlah: dengan.filter(v => v.hasil === h).length })),
      ambang: { cocok: a.ambang_cocok, tinjau: a.ambang_tinjau },
      daftarResmi: { jumlah: daftar.n, berlaku_sejak: daftar.t, umur_hari: daftar.t ? selisihHari(daftar.t) : null },
      pita: await pita({ klaim: 'contoh', skor: 'contoh', daftar_resmi: 'contoh', bukti: 'tunggu' }, L),
    };
    if (tingkat === 'penuh') {
      await catatJejak(u, 'C · Validasi', dengan.map(v => v.id_pelaku));
      hasil.antrean = dengan.filter(v => v.hasil === 'perlu_ditinjau' && !v.diputuskan_oleh).map(v => ({
        id_validasi: v.id_validasi, id_pelaku: v.id_pelaku, nama: v.nama_badan_usaha, lapisan: v.lapisan,
        wilayah: v.kabupaten_kota, klaim: v.klaim_pelaku, skor: v.skor_kemiripan_nama,
        bukti: v.bukti_pendukung, tanggal: v.tanggal_validasi.slice(0, 10),
      }));
      hasil.sudahDiputus = dengan.filter(v => v.diputuskan_oleh).length;
    }
    return hasil;
  };

  fn.putusValidasi = async (u, id, putusan) => {
    wajib(u, 'C', 'penuh');
    if (!['cocok', 'tidak_cocok'].includes(putusan)) throw new Error('Putusan harus cocok atau tidak_cocok');
    const L = lingkup(u);
    const v = await q.get(`SELECT * FROM validasi WHERE id_validasi = ? AND id_pelaku IN (${L.sql})`, id, ...L.params);
    if (!v) throw new Error('Data validasi di luar lingkup peran Anda');
    await q.run('UPDATE validasi SET hasil_cocok=?, diputuskan_oleh=?, tanggal_validasi=? WHERE id_validasi=?',
      putusan, u.nama, new Date().toISOString(), id);
    return fn.validasi(u);
  };

  /* ---------- Layar D · Kebocoran (seluruh angka menunggu akses data) ---------- */
  fn.kebocoran = async (u) => {
    const tingkat = wajib(u, 'D');
    const L = lingkup(u);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);
    const ada = await q.get('SELECT COUNT(*) n FROM transaksi_bulanan');
    const tangga = [
      { lapisan: 'L0', pelaku: 'Principal', alat: ['Qlola'], keterangan: 'kas masuk, pembayaran distributor' },
      { lapisan: 'L1', pelaku: 'Distributor', alat: ['Qlola', 'BritAma Bisnis'], keterangan: 'setoran dari cabang' },
      { lapisan: 'L2', pelaku: 'Cabang distributor', alat: ['BRImo Bisnis', 'BritAma Bisnis'], keterangan: 'setoran dari kios' },
      { lapisan: 'L3', pelaku: 'Kios / pengecer', alat: ['BRImo', 'BRILink'], keterangan: 'pembayaran petani, modal kerja' },
    ].map(t => ({ ...t, jumlah_pelaku: hitung.find(x => x.lapisan === t.lapisan)?.n ?? 0 }));
    return {
      tingkat, tangga, adaData: (ada?.n ?? 0) > 0,
      porsiPerLapisan: LAPISAN.map(l => ({ lapisan: l, porsi: null, keadaan: 'tunggu' })),
      tren: { periode: [], nilai: [], keadaan: 'tunggu' },
      danaMurah: { saldo_mengendap: null, keadaan: 'tunggu' },
      alasanTunggu: [
        'nilai_transaksi_lewat_bri — sumber: sistem bank, belum ada izin akses',
        'nilai_transaksi_total_rantai — sumber: principal/distributor, belum ada kesepakatan',
        'saldo_mengendap — sumber: sistem bank, belum ada izin akses',
      ],
      pita: await pita({ porsi_kanal: 'tunggu', tren: 'tunggu', saldo: 'tunggu', struktur_lapisan: 'contoh' }, L),
    };
  };

  /* ---------- Layar E · Risiko ---------- */
  fn.risiko = async (u) => {
    const tingkat = wajib(u, 'E');
    const a = await atur();
    const L = lingkup(u);
    const sinyal = await q.all(`SELECT s.*, p.lapisan, p.nama_badan_usaha, p.kabupaten_kota, p.unit_bri_terdekat
      FROM sinyal_risiko s LEFT JOIN pelaku p ON p.id_pelaku = s.id_pelaku
      WHERE s.id_pelaku IS NULL OR s.id_pelaku IN (${L.sql})`, ...L.params);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);

    const perLapisan = LAPISAN.map(l => {
      const total = hitung.find(x => x.lapisan === l)?.n ?? 0;
      const kena = new Set(sinyal.filter(s => s.lapisan === l).map(s => s.id_pelaku)).size;
      const p = pst(kena, total);
      return { lapisan: l, total, bersinyal: kena, persen: p, lampu: lampu(p, a.sinyal_hijau, a.sinyal_kuning, 'turun') };
    });

    /* Tiga dari empat komponen bersumber internal dan belum ada aksesnya,
       jadi indeks TIDAK dihitung sebagian — ditandai menunggu akses data (brief 7). */
    const komponen = [
      { nama: 'Tunggakan L3', bobot: a.bobot_tunggakan_l3, nilai: null, keadaan: 'tunggu', sumber: 'sistem bank' },
      { nama: 'Tunggakan L2', bobot: a.bobot_tunggakan_l2, nilai: null, keadaan: 'tunggu', sumber: 'sistem bank' },
      { nama: 'Penurunan transaksi L1', bobot: a.bobot_transaksi_l1, nilai: null, keadaan: 'tunggu', sumber: 'Modul D' },
      { nama: 'Tekanan sektor', bobot: a.bobot_tekanan_sektor,
        nilai: sinyal.filter(s => s.jenis === 'tekanan_sektor').reduce((m, s) => Math.max(m, s.nilai || 0), 0) || null,
        keadaan: 'contoh', sumber: 'indikator publik' },
    ];

    const hasil = {
      tingkat, perLapisan, komponen,
      indeks: { nilai: null, keadaan: 'tunggu', lampu: 'tunggu', ambang: { hijau: a.berantai_hijau, kuning: a.berantai_kuning } },
      tekananLuar: await indikator(),
      konsentrasi: { nilai: null, keadaan: 'tunggu', alasan: 'butuh eksposur kredit per distributor — sumber sistem bank' },
      pita: await pita({ sinyal_lapangan: 'contoh', indikator_publik: 'contoh', tunggakan: 'tunggu', eksposur: 'tunggu' }, L),
    };

    if (tingkat === 'penuh' || DAFTAR_SINYAL_UNIT.includes(u.peran)) {
      hasil.daftarPantau = sinyal.filter(s => s.id_pelaku).map(s => ({
        id_pelaku: s.id_pelaku, nama: s.nama_badan_usaha, lapisan: s.lapisan, wilayah: s.kabupaten_kota,
        unit: s.unit_bri_terdekat, jenis: s.jenis, sejak: s.aktif_sejak, keterangan: s.keterangan, sumber: s.sumber,
      }));
      await catatJejak(u, 'E · Risiko', hasil.daftarPantau.map(d => d.id_pelaku));
    }
    return hasil;
  };

  /* ---------- Admin ---------- */
  fn.pengaturan = async (u) => {
    if (u.peran !== 'ADMIN') throw new Error('Hanya ADMIN yang boleh membuka pengaturan');
    return semuaPengaturan();
  };
  fn.simpanPengaturan = async (u, kunci, nilai) => {
    if (u.peran !== 'ADMIN') throw new Error('Hanya ADMIN yang boleh mengubah pengaturan');
    if (Number.isNaN(parseFloat(nilai))) throw new Error('Nilai harus angka');
    const { changes } = await q.run('UPDATE pengaturan SET nilai=? WHERE kunci=?', String(nilai), kunci);
    if (!changes) throw new Error('Kunci pengaturan tidak dikenali');
    return semuaPengaturan();
  };
  fn.jejak = async (u) => {
    if (!['ADMIN', 'RISK'].includes(u.peran)) throw new Error('Hanya ADMIN atau RISK yang boleh membuka jejak akses');
    return q.all('SELECT * FROM jejak_akses ORDER BY id DESC LIMIT 200');
  };
  fn.indikator = async () => indikator();

  return { fn, pengguna };
}

/* Dipakai server lokal maupun Worker. `lokal` menentukan apakah daftar PIN boleh tampil. */
export async function tanganiPermintaan({ fn, pengguna }, badan, lokal) {
  const { fn: nama, args = [], token } = badan || {};
  const f = Object.prototype.hasOwnProperty.call(fn, nama) ? fn[nama] : null;
  if (typeof f !== 'function') return { kode: 404, jawab: { ok: false, error: `Fungsi "${nama}" tidak ada` } };
  if (f.hanyaLokal && !lokal) return { kode: 200, jawab: { ok: false, error: 'Daftar PIN hanya tampil saat dijalankan di localhost' } };
  try {
    const u = f.tanpaToken ? null : await pengguna(token);
    const hasil = nama === 'keluar' ? await f(u, token) : await f(u, ...args);
    return { kode: 200, jawab: { ok: true, hasil } };
  } catch (e) {
    return { kode: 200, jawab: { ok: false, error: e.message } };
  }
}
