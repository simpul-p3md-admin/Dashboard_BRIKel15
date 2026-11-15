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
  KEPALA_UNIT: { A: 'penuh', B: 'penuh',   C: 'agregat', D: 'tidak',   E: 'agregat' },
  MANTRI:      { A: 'penuh', B: 'penuh',   C: 'tidak',   D: 'tidak',   E: 'agregat' },
  RISK:        { A: 'agregat', B: 'agregat', C: 'penuh', D: 'penuh',   E: 'penuh' },
  ADMIN:       { A: 'penuh', B: 'penuh',   C: 'penuh',   D: 'penuh',   E: 'penuh' },
};
const DAFTAR_SINYAL_UNIT = ['KEPALA_UNIT', 'MANTRI'];

/* ---------- istilah rantai (K-021) ---------- */
export const LAPISAN = ['L0', 'L1', 'L2', 'L3'];
export const INFO_LAPISAN = {
  L0: { kode: 'Anchor', nama: 'Anchor · PT Pupuk Kujang', ket: 'nasabah Corporate Banking',
        segmen: 'Corporate', kantor: 'Corporate Banking' },
  L1: { kode: 'PUD', nama: 'PUD · Pelaku Usaha Distribusi', ket: 'distributor resmi anchor',
        segmen: 'Komersial / menengah', kantor: 'RO pilot · Komersial' },
  L2: { kode: 'PPTS', nama: 'PPTS · Penerima Pupuk pada Titik Serah', ket: 'menyalurkan ke petani',
        segmen: 'Kecil', kantor: 'Kantor cabang' },
  L3: { kode: 'Tani', nama: 'Petani dan kelompok tani', ket: 'jaringan hilir, potensi mikro dan BRILink',
        segmen: 'Mikro', kantor: 'BRI Unit' },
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

  /* ---------- pembatasan baris: subkueri, bukan daftar id ---------- */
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
  const ringkasPelaku = (p) => ({
    id: p.id_pelaku, nama: p.nama_badan_usaha, lapisan: p.lapisan, kode_lapisan: INFO_LAPISAN[p.lapisan].kode,
    segmen: INFO_LAPISAN[p.lapisan].segmen, wilayah: p.kabupaten_kota, kantor: p.kantor_penanganan,
    tahun_berdiri: p.tahun_berdiri, lama_usaha: p.lama_usaha,
    frekuensi: p.frekuensi_pembelian, volume_ton: p.volume_pembelian_ton, nilai_rp: p.nilai_pembelian_rp,
    skor: p.skor, lampu: p.lampu_skor, sudah_dikunjungi: !!p.sudah_dikunjungi,
  });

  /* ================= fungsi API ================= */
  const fn = {};

  fn.versi = async () => ({ versi: '2.0.0', nama: 'Dashboard Pengawalan Pipeline', mode: 'prototipe' });
  fn.istilah = async () => ({ lapisan: INFO_LAPISAN, alasanTidakCocok: ALASAN_TIDAK_COCOK });
  fn.istilah.tanpaToken = true;

  fn.masuk = async (_u, pin) => {
    const p = await q.get('SELECT * FROM pengguna WHERE pin = ?', String(pin || '').trim());
    if (!p) throw new Error('PIN tidak dikenali');
    const token = acakToken();
    await q.run('INSERT INTO sesi (token,id_pengguna,dibuat) VALUES (?,?,?)', token, p.id_pengguna, new Date().toISOString());
    return { token, saya: await fn.saya(p) };
  };
  fn.masuk.tanpaToken = true;

  /* Daftar PIN sengaja ditampilkan di halaman masuk (keputusan Rafi, 16 Nov 2026): purwarupa ini
     dibagikan untuk dicoba, seluruh isinya data contoh, dan tidak tersambung ke sistem mana pun.
     Bila suatu saat dipakai dengan data sungguhan, kembalikan `fn.daftarPin.hanyaLokal = true`. */
  fn.daftarPin = async () => q.all('SELECT nama,jabatan,peran,pin FROM pengguna ORDER BY rowid');
  fn.daftarPin.tanpaToken = true;

  fn.keluar = async (u, token) => { await q.run('DELETE FROM sesi WHERE token = ?', token); return true; };

  fn.saya = async (u) => {
    const L = lingkup(u);
    const n = await q.get(`SELECT COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql})`, ...L.params);
    return {
      nama: u.nama, jabatan: u.jabatan, peran: u.peran,
      lingkup: u.peran === 'RO' ? (u.lingkup_wilayah || '').split('|').join(', ')
        : u.peran === 'KEPALA_UNIT' || u.peran === 'MANTRI' ? u.lingkup_unit
        : u.peran === 'PRINCIPAL' ? 'Jaringan sendiri' : 'Seluruh rantai',
      akses: AKSES[u.peran], jumlahPelaku: n?.n ?? 0, lapisan: INFO_LAPISAN,
    };
  };

  /* ---------- Layar 0 · Ringkasan ---------- */
  fn.ringkasan = async (u) => {
    const a = await atur();
    const L = lingkup(u);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n, SUM(volume_pembelian_ton) ton, SUM(sudah_dikunjungi) kunjung
      FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);
    const perLapisan = LAPISAN.map(l => {
      const h = hitung.find(x => x.lapisan === l);
      return {
        lapisan: l, ...INFO_LAPISAN[l], jumlah: h?.n ?? 0,
        volume_ton: h?.ton ?? null, dikunjungi: h?.kunjung ?? 0,
      };
    });
    const total = perLapisan.reduce((s, x) => s + x.jumlah, 0);
    const belumDikunjungi = perLapisan.reduce((s, x) => s + (x.jumlah - x.dikunjungi), 0);

    const rows = hitungSkor(await q.all(
      `SELECT * FROM pelaku WHERE id_pelaku IN (${L.sql}) AND lapisan <> 'L0'`, ...L.params), a);
    const utama = rows.filter(p => p.skor !== null && p.skor >= a.prioritas_hijau).length;

    const cakupan = pst(total, a.pelaku_didaftarkan_principal);
    const v = await q.all(`SELECT skor_kemiripan_nama FROM validasi WHERE id_pelaku IN (${L.sql})`, ...L.params);
    const cocok = v.filter(x => hasilCocok(x.skor_kemiripan_nama, a) === 'cocok').length;
    const porsiCocok = v.length ? pst(cocok, v.length) : null;

    const lampuModul = [
      { modul: 'A', nama: 'Peta ekosistem', akses: bisa(u, 'A'), nilai: cakupan, satuan: '% cakupan pemetaan',
        lampu: lampu(cakupan, a.cakupan_hijau, a.cakupan_kuning), keadaan: 'contoh' },
      { modul: 'B', nama: 'Prioritas', akses: bisa(u, 'B'), nilai: utama, satuan: 'prospek utama',
        lampu: utama ? 'hijau' : 'kuning', keadaan: 'contoh' },
      { modul: 'C', nama: 'Validasi', akses: bisa(u, 'C'), nilai: porsiCocok, satuan: '% klaim cocok',
        lampu: lampu(porsiCocok, 80, 60), keadaan: 'contoh' },
      { modul: 'D', nama: 'Kebocoran', akses: bisa(u, 'D'), nilai: null, satuan: 'porsi kanal BRI', lampu: 'tunggu', keadaan: 'tunggu' },
      { modul: 'E', nama: 'Risiko', akses: bisa(u, 'E'), nilai: null, satuan: 'indeks berantai', lampu: 'tunggu', keadaan: 'tunggu' },
    ].filter(x => x.akses !== 'tidak');

    return {
      perLapisan, kedalaman: perLapisan.filter(x => x.jumlah > 0).length,
      totalPelaku: total, belumDikunjungi, prospekUtama: utama,
      didaftarkan: a.pelaku_didaftarkan_principal, cakupan, lampuModul,
      volumeTotal: rows.reduce((s, p) => s + (p.volume_pembelian_ton || 0), 0),
      indikator: (await indikator()).slice(0, 3),
      pita: await pita({ rantai: 'contoh', mutu_prospek: 'contoh', validasi: 'contoh', kebocoran: 'tunggu', indikator: 'contoh' }, L),
    };
  };

  /* ---------- Layar A · Peta Ekosistem ---------- */
  fn.peta = async (u) => {
    const tingkat = wajib(u, 'A');
    const a = await atur();
    const L = lingkup(u);
    const semua = await q.all(`SELECT * FROM pelaku WHERE id_pelaku IN (${L.sql}) ORDER BY lapisan, nama_badan_usaha`, ...L.params);
    const rows = hitungSkor(semua, a);
    if (tingkat === 'penuh') await catatJejak(u, 'A · Peta Ekosistem', rows.map(p => p.id_pelaku));

    const titik = rows.filter(p => p.lat).map(p => tingkat === 'penuh'
      ? { id: p.id_pelaku, lapisan: p.lapisan, nama: p.nama_badan_usaha, wilayah: p.kabupaten_kota,
          lat: p.lat, lng: p.lng, skor: p.skor }
      : { lapisan: p.lapisan, wilayah: p.kabupaten_kota, lat: p.lat, lng: p.lng });

    const perLapisan = LAPISAN.map(l => ({
      lapisan: l, ...INFO_LAPISAN[l], jumlah: rows.filter(p => p.lapisan === l).length,
    }));
    const l1 = perLapisan[1].jumlah, l2 = perLapisan[2].jumlah, l3 = perLapisan[3].jumlah;
    const cakupan = pst(rows.length, a.pelaku_didaftarkan_principal);
    const segar = rows.length ? Math.round(rows.reduce((s, p) => s + selisihHari(p.tanggal_pembaruan_data), 0) / rows.length) : null;
    const perWilayah = Object.entries(rows.reduce((m, p) => (m[p.kabupaten_kota] = (m[p.kabupaten_kota] || 0) + 1, m), {}))
      .map(([wilayah, jumlah]) => ({ wilayah, jumlah })).sort((x, y) => y.jumlah - x.jumlah);

    return {
      tingkat, titik, perLapisan, perWilayah,
      pohon: tingkat === 'penuh'
        ? rows.map(p => ({ id: p.id_pelaku, induk: p.induk_pelaku, lapisan: p.lapisan,
            nama: p.nama_badan_usaha, wilayah: p.kabupaten_kota, skor: p.skor }))
        : null,
      metrik: [
        { nama: 'Cakupan pemetaan', nilai: cakupan, satuan: '%', lampu: lampu(cakupan, a.cakupan_hijau, a.cakupan_kuning),
          catatan: `${rows.length} terpetakan dari ${a.pelaku_didaftarkan_principal} didaftarkan anchor` },
        { nama: 'Kedalaman rantai', nilai: perLapisan.filter(x => x.jumlah > 0).length, satuan: 'lapisan',
          lampu: lampu(perLapisan.filter(x => x.jumlah > 0).length, 4, 3), catatan: 'anchor sampai petani' },
        { nama: 'Kesegaran data', nilai: segar, satuan: 'hari',
          lampu: lampu(segar, a.kesegaran_hijau, a.kesegaran_kuning, 'turun'), catatan: 'rata-rata hari sejak pembaruan' },
        { nama: 'Multiplier rata-rata PUD', nilai: l1 ? Math.round(((l2 + l3) / l1) * 10) / 10 : null, satuan: 'pelaku',
          lampu: 'netral', catatan: `${l2} PPTS dan ${l3} kelompok tani di bawah ${l1} PUD` },
      ],
      pita: await pita({ identitas: tingkat === 'penuh' ? 'contoh' : 'agregat', lokasi: 'contoh', hubungan: 'contoh', status_nasabah: 'tunggu' }, L),
    };
  };

  fn.pelaku = async (u, id) => {
    wajib(u, 'A', 'penuh');
    const a = await atur();
    const L = lingkup(u);
    const baris = await q.get(`SELECT * FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${L.sql})`, id, ...L.params);
    if (!baris) throw new Error('Pelaku di luar lingkup peran Anda');
    await catatJejak(u, 'A · Kartu pelaku', [id]);

    /* multiplier: jumlah seluruh keturunan, bukan hanya anak langsung */
    const semua = await q.all('SELECT id_pelaku, induk_pelaku, lapisan FROM pelaku');
    const anakDari = new Map();
    for (const x of semua) {
      if (!x.induk_pelaku) continue;
      if (!anakDari.has(x.induk_pelaku)) anakDari.set(x.induk_pelaku, []);
      anakDari.get(x.induk_pelaku).push(x.id_pelaku);
    }
    let turunan = 0; const antre = [...(anakDari.get(id) || [])];
    while (antre.length) { const x = antre.pop(); turunan++; antre.push(...(anakDari.get(x) || [])); }

    const [p] = hitungSkor([baris], a);
    const r = await q.get('SELECT * FROM rujukan WHERE id_pelaku=?', id);
    return {
      pelaku: { ...p, umur_data: selisihHari(p.tanggal_pembaruan_data), info: INFO_LAPISAN[p.lapisan] },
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
    };
  };

  /* ---------- Layar B · Prioritas Kunjungan (dulu Pipeline) ----------
     Diubah atas masukan RO Jakarta (K-016): isinya mutu prospek dan urutan siapa
     didatangi lebih dulu, bukan tahapan rujukan. */
  fn.pipeline = async (u, saring = {}) => {
    const tingkat = wajib(u, 'B');
    const a = await atur();
    const L = lingkup(u);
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

    /* pembagian ke kantor: inti permintaan RO — dari sebaran ini, siapa ke cabang mana */
    const perKantor = Object.values(rows.reduce((m, p) => {
      const k = p.kantor_penanganan || 'belum ditentukan';
      m[k] ||= { kantor: k, jumlah: 0, utama: 0, belum_dikunjungi: 0, volume_ton: 0, nilai_rp: 0 };
      m[k].jumlah++;
      if (p.skor !== null && p.skor >= a.prioritas_hijau) m[k].utama++;
      if (!p.sudah_dikunjungi) m[k].belum_dikunjungi++;
      m[k].volume_ton += p.volume_pembelian_ton || 0;
      m[k].nilai_rp += p.nilai_pembelian_rp || 0;
      return m;
    }, {})).sort((x, y) => y.volume_ton - x.volume_ton);

    const perLapisan = LAPISAN.filter(l => l !== 'L0').map(l => {
      const d = rows.filter(p => p.lapisan === l);
      return {
        lapisan: l, ...INFO_LAPISAN[l], jumlah: d.length,
        volume_ton: d.reduce((s, p) => s + (p.volume_pembelian_ton || 0), 0),
        belum_dikunjungi: d.filter(p => !p.sudah_dikunjungi).length,
      };
    });

    const hasil = {
      tingkat, perKantor, perLapisan,
      pilihan: { wilayah: semuaWilayah, kantor: semuaKantor, lapisan: LAPISAN.filter(l => l !== 'L0').map(l => ({ kode: l, ...INFO_LAPISAN[l] })) },
      saring,
      bobot: { lama_usaha: a.bobot_lama_usaha, frekuensi: a.bobot_frekuensi, volume: a.bobot_volume, acuan_lama: a.acuan_lama_usaha },
      ambang: { hijau: a.prioritas_hijau, kuning: a.prioritas_kuning },
      metrik: [
        { nama: 'Prospek dalam saringan', nilai: rows.length, satuan: 'pelaku', lampu: 'netral',
          catatan: 'setelah penyaring diterapkan' },
        { nama: 'Prospek utama', nilai: utama.length, satuan: 'pelaku', lampu: utama.length ? 'hijau' : 'kuning',
          catatan: `skor ≥ ${a.prioritas_hijau}` },
        { nama: 'Belum dikunjungi', nilai: belum.length, satuan: 'pelaku',
          lampu: lampu(pst(belum.length, rows.length), 30, 60, 'turun'), catatan: 'menurut tanda unit kerja' },
        { nama: 'Volume dalam saringan', nilai: Math.round(totalTon), satuan: 'ton/bulan', lampu: 'netral',
          catatan: `setara Rp${Math.round(totalRp / 1e9)} miliar per bulan` },
      ],
      pita: await pita({ lama_usaha: 'contoh', frekuensi: 'contoh', volume: 'contoh', nilai_transaksi_bri: 'tunggu' }, L),
    };

    if (tingkat === 'penuh') {
      await catatJejak(u, 'B · Prioritas Kunjungan', rows.map(p => p.id_pelaku));
      hasil.prospek = rows.map(ringkasPelaku);
      const belumRows = rows.filter(p => !p.sudah_dikunjungi);
      hasil.teratas = belumRows.slice(0, 10).map(ringkasPelaku);
      /* Skor dinormalkan per lapisan, jadi satu PUD tidak boleh diadu dengan satu kelompok tani
         dalam satu daftar. Tanpa penyaring lapisan, daftar teratas dipecah per lapisan:
         RO menggarap PUD, kantor cabang menggarap PPTS, unit menggarap jaringan hilir. */
      hasil.teratasPerLapisan = saring.lapisan ? null
        : LAPISAN.filter(l => l !== 'L0').map(l => ({
            lapisan: l, ...INFO_LAPISAN[l],
            daftar: belumRows.filter(p => p.lapisan === l).slice(0, 5).map(ringkasPelaku),
          })).filter(x => x.daftar.length);
    }
    return hasil;
  };

  /* ---------- Layar C · Validasi ---------- */
  fn.validasi = async (u) => {
    const tingkat = wajib(u, 'C');
    const a = await atur();
    const L = lingkup(u);
    const rows = await q.all(`SELECT v.*, p.nama_badan_usaha, p.lapisan, p.kabupaten_kota, p.kantor_penanganan, p.sudah_dikunjungi
      FROM validasi v JOIN pelaku p ON p.id_pelaku = v.id_pelaku
      WHERE v.id_pelaku IN (${L.sql}) ORDER BY v.skor_kemiripan_nama`, ...L.params);
    const dengan = rows.map(v => ({ ...v, hasil: hasilCocok(v.skor_kemiripan_nama, a) }));
    const daftar = await q.get('SELECT MAX(berlaku_sejak) t, COUNT(*) n FROM daftar_resmi_principal');
    const kunjungan = await q.get(`SELECT COUNT(*) n, SUM(sudah_dikunjungi) k FROM pelaku
      WHERE id_pelaku IN (${L.sql}) AND lapisan <> 'L0'`, ...L.params);

    const hasil = {
      tingkat, total: dengan.length,
      hitung: ['cocok', 'perlu_ditinjau', 'tidak_cocok'].map(h => ({ hasil: h, jumlah: dengan.filter(v => v.hasil === h).length })),
      ambang: { cocok: a.ambang_cocok, tinjau: a.ambang_tinjau },
      daftarResmi: { jumlah: daftar.n, berlaku_sejak: daftar.t, umur_hari: daftar.t ? selisihHari(daftar.t) : null },
      kunjungan: { total: kunjungan?.n ?? 0, sudah: kunjungan?.k ?? 0, belum: (kunjungan?.n ?? 0) - (kunjungan?.k ?? 0) },
      alasanTersedia: ALASAN_TIDAK_COCOK,
      pita: await pita({ klaim: 'contoh', skor: 'contoh', daftar_resmi: 'contoh', status_kunjungan: 'contoh', bukti: 'tunggu' }, L),
    };
    if (tingkat === 'penuh') {
      await catatJejak(u, 'C · Validasi', dengan.map(v => v.id_pelaku));
      hasil.antrean = dengan.filter(v => v.hasil === 'perlu_ditinjau' && !v.diputuskan_oleh).map(v => ({
        id_validasi: v.id_validasi, id_pelaku: v.id_pelaku, nama: v.nama_badan_usaha, lapisan: v.lapisan,
        kode_lapisan: INFO_LAPISAN[v.lapisan].kode, wilayah: v.kabupaten_kota, kantor: v.kantor_penanganan,
        klaim: v.klaim_pelaku, skor: v.skor_kemiripan_nama, bukti: v.bukti_pendukung,
        sudah_dikunjungi: !!v.sudah_dikunjungi, tanggal: v.tanggal_validasi.slice(0, 10),
      }));
      hasil.diputus = dengan.filter(v => v.diputuskan_oleh)
        .sort((x, y) => String(y.tanggal_validasi).localeCompare(String(x.tanggal_validasi)))
        .slice(0, 30)
        .map(v => ({
          id_pelaku: v.id_pelaku, nama: v.nama_badan_usaha, hasil: v.hasil_cocok,
          alasan: v.alasan_tidak_cocok, oleh: v.diputuskan_oleh, tanggal: String(v.tanggal_validasi).slice(0, 10),
        }));
    }
    return hasil;
  };

  fn.putusValidasi = async (u, id, putusan, alasan) => {
    wajib(u, 'C', 'penuh');
    if (!['cocok', 'tidak_cocok'].includes(putusan)) throw new Error('Putusan harus cocok atau tidak_cocok');
    if (putusan === 'tidak_cocok' && !alasan) throw new Error('Putusan tidak cocok wajib disertai alasan');
    const L = lingkup(u);
    const v = await q.get(`SELECT * FROM validasi WHERE id_validasi = ? AND id_pelaku IN (${L.sql})`, id, ...L.params);
    if (!v) throw new Error('Data validasi di luar lingkup peran Anda');
    await q.run('UPDATE validasi SET hasil_cocok=?, diputuskan_oleh=?, tanggal_validasi=?, alasan_tidak_cocok=? WHERE id_validasi=?',
      putusan, u.nama, new Date().toISOString(), putusan === 'tidak_cocok' ? alasan : null, id);
    return fn.validasi(u);
  };

  /* Tanda "sudah / belum dikunjungi" oleh unit kerja — pindah ke modul C atas masukan RO. */
  fn.tandaiKunjungan = async (u, idPelaku, sudah) => {
    wajib(u, 'B', 'penuh');
    const L = lingkup(u);
    const p = await q.get(`SELECT id_pelaku FROM pelaku WHERE id_pelaku = ? AND id_pelaku IN (${L.sql})`, idPelaku, ...L.params);
    if (!p) throw new Error('Pelaku di luar lingkup peran Anda');
    await q.run('UPDATE pelaku SET sudah_dikunjungi=? WHERE id_pelaku=?', sudah ? 1 : 0, idPelaku);
    await catatJejak(u, 'C · Tanda kunjungan', [idPelaku]);
    return { id_pelaku: idPelaku, sudah_dikunjungi: !!sudah };
  };

  /* ---------- Layar D · Kebocoran ---------- */
  fn.kebocoran = async (u) => {
    const tingkat = wajib(u, 'D');
    const L = lingkup(u);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);
    const ada = await q.get('SELECT COUNT(*) n FROM transaksi_bulanan');
    const alat = { L0: ['Qlola'], L1: ['Qlola', 'BritAma Bisnis'], L2: ['BRImo Bisnis', 'BritAma Bisnis'], L3: ['BRImo', 'BRILink'] };
    const tangga = LAPISAN.map(l => ({
      lapisan: l, ...INFO_LAPISAN[l], alat: alat[l],
      jumlah_pelaku: hitung.find(x => x.lapisan === l)?.n ?? 0,
    }));
    return {
      tingkat, tangga, adaData: (ada?.n ?? 0) > 0,
      porsiPerLapisan: LAPISAN.map(l => ({ lapisan: l, ...INFO_LAPISAN[l], porsi: null, keadaan: 'tunggu' })),
      tren: { periode: [], nilai: [], keadaan: 'tunggu' },
      danaMurah: { saldo_mengendap: null, keadaan: 'tunggu' },
      alasanTunggu: [
        'nilai_transaksi_lewat_bri — sumber: sistem bank, belum ada izin akses',
        'nilai_transaksi_total_rantai — sumber: anchor dan PUD, belum ada kesepakatan',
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
    const sinyal = await q.all(`SELECT s.*, p.lapisan, p.nama_badan_usaha, p.kabupaten_kota, p.unit_bri_terdekat, p.kantor_penanganan
      FROM sinyal_risiko s LEFT JOIN pelaku p ON p.id_pelaku = s.id_pelaku
      WHERE s.id_pelaku IS NULL OR s.id_pelaku IN (${L.sql})`, ...L.params);
    const hitung = await q.all(`SELECT lapisan, COUNT(*) n FROM pelaku WHERE id_pelaku IN (${L.sql}) GROUP BY lapisan`, ...L.params);

    const perLapisan = LAPISAN.map(l => {
      const total = hitung.find(x => x.lapisan === l)?.n ?? 0;
      const kena = new Set(sinyal.filter(s => s.lapisan === l).map(s => s.id_pelaku)).size;
      const p = pst(kena, total);
      return { lapisan: l, ...INFO_LAPISAN[l], total, bersinyal: kena, persen: p,
        lampu: lampu(p, a.sinyal_hijau, a.sinyal_kuning, 'turun') };
    });

    const komponen = [
      { nama: 'Tunggakan petani / kelompok tani', bobot: a.bobot_tunggakan_l3, nilai: null, keadaan: 'tunggu', sumber: 'sistem bank' },
      { nama: 'Tunggakan PPTS', bobot: a.bobot_tunggakan_l2, nilai: null, keadaan: 'tunggu', sumber: 'sistem bank' },
      { nama: 'Penurunan transaksi PUD', bobot: a.bobot_transaksi_l1, nilai: null, keadaan: 'tunggu', sumber: 'Modul D' },
      { nama: 'Tekanan sektor', bobot: a.bobot_tekanan_sektor,
        nilai: sinyal.filter(s => s.jenis === 'tekanan_sektor').reduce((m, s) => Math.max(m, s.nilai || 0), 0) || null,
        keadaan: 'contoh', sumber: 'indikator publik' },
    ];

    const hasil = {
      tingkat, perLapisan, komponen,
      indeks: { nilai: null, keadaan: 'tunggu', lampu: 'tunggu', ambang: { hijau: a.berantai_hijau, kuning: a.berantai_kuning } },
      tekananLuar: await indikator(),
      konsentrasi: { nilai: null, keadaan: 'tunggu', alasan: 'butuh eksposur kredit per PUD — sumber sistem bank' },
      pita: await pita({ sinyal_lapangan: 'contoh', indikator_publik: 'contoh', tunggakan: 'tunggu', eksposur: 'tunggu' }, L),
    };

    if (tingkat === 'penuh' || DAFTAR_SINYAL_UNIT.includes(u.peran)) {
      hasil.daftarPantau = sinyal.filter(s => s.id_pelaku).map(s => ({
        id_pelaku: s.id_pelaku, nama: s.nama_badan_usaha, lapisan: s.lapisan,
        kode_lapisan: INFO_LAPISAN[s.lapisan]?.kode, wilayah: s.kabupaten_kota,
        kantor: s.kantor_penanganan, jenis: s.jenis, sejak: s.aktif_sejak,
        keterangan: s.keterangan, sumber: s.sumber,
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
