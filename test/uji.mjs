/* Uji aturan hak akses dan perhitungan. Jalankan server dulu, lalu: node test/uji.mjs
   Bisa diarahkan ke mana saja: $env:API = "https://.../api" */
const URL_API = process.env.API || 'http://localhost:8080/api';
let lulus = 0, gagal = 0;

async function panggil(token, fn, ...args) {
  const r = await fetch(URL_API, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ fn, args, token }),
  });
  return r.json();
}
function cek(nama, syarat) {
  if (syarat) { lulus++; console.log('  ok   ' + nama); }
  else { gagal++; console.log('  GAGAL ' + nama); }
}
const masuk = async (pin) => (await panggil(null, 'masuk', pin)).hasil.token;

const PIN = { PRINCIPAL: '417203', RM_CB: '528614', RO: '630925', KEPALA_UNIT: '741836', MANTRI: '852947', RISK: '963158', ADMIN: '174269' };
const MATRIKS = {
  PRINCIPAL:   { peta: 'penuh', pipeline: 'agregat', validasi: 'penuh',   kebocoran: 'tidak',   risiko: 'tidak' },
  RM_CB:       { peta: 'penuh', pipeline: 'penuh',   validasi: 'penuh',   kebocoran: 'agregat', risiko: 'penuh' },
  RO:          { peta: 'penuh', pipeline: 'penuh',   validasi: 'agregat', kebocoran: 'agregat', risiko: 'penuh' },
  KEPALA_UNIT: { peta: 'penuh', pipeline: 'penuh',   validasi: 'agregat', kebocoran: 'tidak',   risiko: 'agregat' },
  MANTRI:      { peta: 'penuh', pipeline: 'penuh',   validasi: 'tidak',   kebocoran: 'tidak',   risiko: 'agregat' },
  RISK:        { peta: 'agregat', pipeline: 'agregat', validasi: 'penuh', kebocoran: 'penuh',   risiko: 'penuh' },
};

console.log('\nUji hak akses dan perhitungan\n');
const token = {};
for (const [peran, pin] of Object.entries(PIN)) token[peran] = await masuk(pin);

console.log('1. Matriks hak lihat per modul');
for (const [peran, baris] of Object.entries(MATRIKS)) {
  for (const [layar, harus] of Object.entries(baris)) {
    const j = await panggil(token[peran], layar);
    if (harus === 'tidak') cek(`${peran} ${layar}: ditolak di API`, !j.ok && /tidak berhak/i.test(j.error));
    else cek(`${peran} ${layar}: ${harus}`, j.ok && j.hasil.tingkat === harus);
  }
}

console.log('\n2. Pemisahan wilayah bersifat keras');
{
  const ro = (await panggil(token.RO, 'peta')).hasil;
  const sah = ['Kabupaten Karawang', 'Kabupaten Subang', 'Kabupaten Purwakarta',
    'Kabupaten Indramayu', 'Kabupaten Bekasi'];
  cek('RO hanya melihat wilayahnya', ro.titik.every(t => sah.includes(t.wilayah)));
  const semua = (await panggil(token.RM_CB, 'peta')).hasil;
  cek('RO melihat lebih sedikit pelaku daripada RM_CB', ro.titik.length < semua.titik.length);
  const luar = semua.titik.find(t => !sah.includes(t.wilayah));
  const coba = await panggil(token.RO, 'pelaku', luar.id);
  cek('RO ditolak saat memanggil id pelaku luar wilayah langsung', !coba.ok && /lingkup/i.test(coba.error));
}

console.log('\n3. Tingkat agregat tidak memuat identitas');
{
  const risk = (await panggil(token.RISK, 'peta')).hasil;
  cek('RISK tidak menerima nama pelaku di peta', risk.titik.every(t => !t.nama) && risk.pohon === null);
  const p = (await panggil(token.PRINCIPAL, 'pipeline')).hasil;
  cek('PRINCIPAL tidak menerima daftar prospek', p.prospek === undefined && p.teratas === undefined);
  cek('PRINCIPAL tetap menerima rekap kantor dan metrik', Array.isArray(p.perKantor) && Array.isArray(p.metrik));
}

console.log('\n4. Lingkup Kepala Unit dan Mantri');
{
  const k = (await panggil(token.KEPALA_UNIT, 'pipeline')).hasil;
  const semua = (await panggil(token.RM_CB, 'pipeline')).hasil;
  cek('KEPALA_UNIT melihat lebih sedikit prospek daripada RM_CB', k.prospek.length > 0 && k.prospek.length < semua.prospek.length);
  const m = (await panggil(token.MANTRI, 'pipeline')).hasil;
  cek('MANTRI juga dibatasi lingkupnya', m.prospek.length > 0 && m.prospek.length < semua.prospek.length);
  const e = (await panggil(token.KEPALA_UNIT, 'risiko')).hasil;
  cek('KEPALA_UNIT mendapat daftar pelaku bersinyal di unitnya', Array.isArray(e.daftarPantau));
}

console.log('\n5. Prioritas: urutan, saringan, dan pembagian kantor');
{
  const d = (await panggil(token.RM_CB, 'pipeline')).hasil;
  cek('prospek terurut dari skor tertinggi',
    d.prospek.every((p, i) => i === 0 || (d.prospek[i - 1].skor ?? -1) >= (p.skor ?? -1)));
  cek('anchor tidak ikut jadi prospek', d.prospek.every(p => p.kode_lapisan !== 'Anchor'));
  cek('tiap prospek punya mutu usaha', d.prospek.every(p => p.volume_ton !== null && p.frekuensi !== null && p.lama_usaha !== null));
  cek('pembagian kantor terisi', d.perKantor.length > 1 && d.perKantor.every(k => k.kantor && k.jumlah > 0));
  cek('teratas hanya yang belum dikunjungi', d.teratas.every(p => !p.sudah_dikunjungi));

  const saring = (await panggil(token.RM_CB, 'pipeline', { minTon: 50 })).hasil;
  cek('saringan volume menyaring', saring.prospek.length < d.prospek.length && saring.prospek.every(p => p.volume_ton >= 50));
  const satu = (await panggil(token.RM_CB, 'pipeline', { lapisan: 'L1' })).hasil;
  cek('saringan lapisan menyaring', satu.prospek.every(p => p.kode_lapisan === 'Distributor'));
}

console.log('\n6. Bobot prioritas tersimpan di basis data, bukan di kode');
{
  const awal = (await panggil(token.RM_CB, 'pipeline')).hasil.prospek[0];
  await panggil(token.ADMIN, 'simpanPengaturan', 'bobot_volume', '0');
  await panggil(token.ADMIN, 'simpanPengaturan', 'bobot_lama_usaha', '1');
  const sesudah = (await panggil(token.RM_CB, 'pipeline')).hasil.prospek[0];
  cek('mengubah bobot mengubah peringkat teratas', awal.id !== sesudah.id || awal.skor !== sesudah.skor);
  await panggil(token.ADMIN, 'simpanPengaturan', 'bobot_volume', '0.5');
  await panggil(token.ADMIN, 'simpanPengaturan', 'bobot_lama_usaha', '0.2');
  const pulih = (await panggil(token.RM_CB, 'pipeline')).hasil.prospek[0];
  cek('peringkat kembali seperti semula', pulih.id === awal.id);
  const tolak = await panggil(token.RM_CB, 'simpanPengaturan', 'bobot_volume', '9');
  cek('non-admin ditolak mengubah pengaturan', !tolak.ok);
}

console.log('\n7. Validasi: status kunjungan dan alasan tidak cocok');
{
  const d = (await panggil(token.RM_CB, 'validasi')).hasil;
  cek('ringkasan kunjungan tersedia', d.kunjungan && d.kunjungan.total > 0);
  cek('daftar alasan tersedia', Array.isArray(d.alasanTersedia) && d.alasanTersedia.length >= 3);

  const antre = d.antrean[0];
  if (!antre) { cek('ada antrean untuk diuji', false); }
  else {
    const tanpaAlasan = await panggil(token.RM_CB, 'putusValidasi', antre.id_validasi, 'tidak_cocok');
    cek('tidak cocok tanpa alasan ditolak', !tanpaAlasan.ok && /alasan/i.test(tanpaAlasan.error));
    const dengan = await panggil(token.RM_CB, 'putusValidasi', antre.id_validasi, 'tidak_cocok', d.alasanTersedia[0]);
    cek('tidak cocok dengan alasan diterima', dengan.ok);
    cek('alasan tersimpan dan terbaca', dengan.hasil.diputus.some(v => v.id_pelaku === antre.id_pelaku && v.alasan === d.alasanTersedia[0]));
  }

  const p = (await panggil(token.KEPALA_UNIT, 'pipeline')).hasil.prospek[0];
  const tandai = await panggil(token.KEPALA_UNIT, 'tandaiKunjungan', p.id, !p.sudah_dikunjungi);
  cek('unit kerja bisa menandai kunjungan', tandai.ok && tandai.hasil.sudah_dikunjungi === !p.sudah_dikunjungi);
  await panggil(token.KEPALA_UNIT, 'tandaiKunjungan', p.id, p.sudah_dikunjungi);
  const tolak = await panggil(token.MANTRI, 'tandaiKunjungan', 'A0', true);
  cek('menandai pelaku di luar lingkup ditolak', !tolak.ok);
}

console.log('\n8. Modul D dan indeks berantai menunggu akses data');
{
  const d = (await panggil(token.RISK, 'kebocoran')).hasil;
  cek('porsi kanal BRI tidak diisi angka', d.porsiPerLapisan.every(p => p.porsi === null));
  cek('tangga alat transaksi memakai sebutan sehari-hari', d.tangga.some(t => t.kode === 'Distributor') && d.tangga.some(t => t.kode === 'Kios'));
  const e = (await panggil(token.RISK, 'risiko')).hasil;
  cek('indeks berantai tidak dihitung sebagian', e.indeks.nilai === null && e.indeks.keadaan === 'tunggu');
  cek('tiga komponen indeks menunggu data', e.komponen.filter(k => k.keadaan === 'tunggu').length === 3);
}

console.log('\n9. Jejak akses tercatat');
{
  const sebelum = (await panggil(token.ADMIN, 'jejak')).hasil.length;
  await panggil(token.RM_CB, 'peta');
  const sesudah = (await panggil(token.ADMIN, 'jejak')).hasil;
  cek('pembukaan layar beridentitas menambah jejak', sesudah.length > sebelum || sebelum >= 200);
  cek('jejak memuat peran dan jumlah pelaku', sesudah[0].peran && sesudah[0].jumlah > 0);
}

console.log('\n10. Kartu pelaku dan multiplier');
{
  const pud = (await panggil(token.RM_CB, 'pipeline', { lapisan: 'L1' })).hasil.prospek[0];
  const d = (await panggil(token.RM_CB, 'pelaku', pud.id)).hasil;
  cek('kartu distributor memuat multiplier seluruh keturunan', d.multiplier.seluruh >= d.multiplier.langsung && d.multiplier.langsung > 0);
  cek('kartu memuat jaringan langsung', Array.isArray(d.anak) && d.anak.length === d.multiplier.langsung);
  cek('kartu memuat mutu usaha', d.pelaku.volume_pembelian_ton > 0 && d.pelaku.lama_usaha > 0);
}

console.log('\n11. Banyak rantai: pemisahan, sebutan lapisan, dan lingkup peran');
{
  const d = (await panggil(token.RM_CB, 'daftarRantai')).hasil;
  cek('daftar rantai berisi lebih dari satu rantai', d.kartu.length >= 5);
  cek('ada rantai yang daftarnya terbuka dan ada yang menunggu',
    d.kartu.some(k => k.status_data === 'terbuka') && d.kartu.some(k => k.status_data === 'menunggu'));
  cek('kelima rantai terisi calon nasabah', d.kartu.every(k => k.terpetakan > 50));
  cek('rantai yang daftarnya harus diminta ke anchor tetap diberi keterangan itu',
    d.kartu.filter(k => k.status_data === 'menunggu').every(k => /diminta ke anchor/.test(k.label_status)));

  /* PRINCIPAL hanya boleh melihat rantainya sendiri — dipasang di kueri, bukan di tampilan. */
  const dp = (await panggil(token.PRINCIPAL, 'daftarRantai')).hasil;
  cek('PRINCIPAL hanya melihat satu rantai', dp.kartu.length === 1 && dp.kartu[0].id === 'R-PUPUK');
  const tolak = await panggil(token.PRINCIPAL, 'pilihRantai', 'R-SEMEN');
  cek('PRINCIPAL ditolak saat memilih rantai lain', !tolak.ok && /lingkup/i.test(tolak.error));

  /* Berpindah rantai harus mengganti isi seluruh layar, bukan hanya judulnya. */
  const pupuk = (await panggil(token.RM_CB, 'ringkasan')).hasil;
  await panggil(token.RM_CB, 'pilihRantai', 'R-SEMEN');
  const semen = (await panggil(token.RM_CB, 'ringkasan')).hasil;
  cek('ringkasan ikut berganti saat rantai dipindah', semen.rantai.id === 'R-SEMEN' && semen.totalPelaku !== pupuk.totalPelaku);

  const petaSemen = (await panggil(token.RM_CB, 'peta')).hasil;
  cek('sebutan lapisan mengikuti rantai', petaSemen.perLapisan[1].kode === 'Distributor');
  cek('peta tidak membocorkan pelaku rantai lain',
    petaSemen.pohon.every(p => p.id.startsWith('R-SEMEN')));

  const prioritasSemen = (await panggil(token.RM_CB, 'pipeline')).hasil;
  cek('prioritas hanya memuat pelaku rantai yang dibuka',
    prioritasSemen.prospek.every(p => p.id.startsWith('R-SEMEN')));

  /* Memanggil id pelaku rantai lain secara langsung harus ditolak. */
  const idPupuk = pupuk.perLapisan[1].jumlah ? 'R-PUPUK-L1-01' : null;
  const curi = await panggil(token.RM_CB, 'pelaku', idPupuk);
  cek('id pelaku rantai lain ditolak saat rantai lain sedang dibuka', !curi.ok && /lingkup/i.test(curi.error));

  await panggil(token.RM_CB, 'pilihRantai', 'R-PUPUK');
  const balik = (await panggil(token.RM_CB, 'ringkasan')).hasil;
  cek('bisa kembali ke rantai semula', balik.rantai.id === 'R-PUPUK' && balik.totalPelaku === pupuk.totalPelaku);

  const lintas = (await panggil(token.RM_CB, 'lintasRantai')).hasil;
  cek('lintas rantai memuat semua rantai dan satu kalimat kesimpulan',
    lintas.baris.length === d.kartu.length && typeof lintas.insight === 'string' && lintas.insight.length > 20);
}

console.log('\n12. Setiap layar memberi satu kalimat kesimpulan');
{
  for (const layar of ['ringkasan', 'peta', 'pipeline', 'validasi', 'kebocoran', 'risiko']) {
    const j = await panggil(token.RM_CB, layar);
    cek(`${layar} memberi kalimat kesimpulan`, j.ok && typeof j.hasil.insight === 'string' && j.hasil.insight.length > 20);
  }
  const r = (await panggil(token.RM_CB, 'ringkasan')).hasil;
  cek('ringkasan menampilkan paling banyak tiga angka', r.angka.length <= 3);
}

console.log('\n14. Halaman direksi');
{
  const d = (await panggil(token.RM_CB, 'direksi')).hasil;
  cek('memuat empat angka dan satu kalimat kesimpulan', d.angka.length === 4 && d.insight.length > 40);
  cek('corong lima tahap, menurun', d.corong.length === 5
    && d.corong[0].nilai >= d.corong[1].nilai && d.corong[1].nilai >= d.corong[2].nilai);
  cek('dua tahap terakhir corong tidak diisi angka', d.corong.slice(3).every(c => c.nilai === null && c.keadaan === 'tunggu'));
  cek('memuat kelima rantai', d.perRantai.length === 5);
  cek('peringkat daerah urut dari porsi belum terbesar',
    d.perDaerah.every((x, i, a) => i === 0 || a[i - 1].porsi_belum >= x.porsi_belum));
  cek('daerah kecil tidak ikut diperingkat', d.perDaerah.every(x => x.terpetakan >= 8));
  cek('titik peta mencakup banyak provinsi', new Set(d.titik.map(t => t.provinsi)).size >= 15);

  const ro = (await panggil(token.RO, 'direksi')).hasil;
  const sah = ['Kabupaten Karawang', 'Kabupaten Subang', 'Kabupaten Purwakarta', 'Kabupaten Indramayu', 'Kabupaten Bekasi'];
  cek('RO hanya melihat wilayahnya di halaman direksi',
    ro.titik.filter(t => t.lapisan !== 'L0').every(t => sah.includes(t.wilayah)));

  const risk = (await panggil(token.RISK, 'direksi')).hasil;
  cek('RISK melihat halaman direksi tanpa nama pelaku', risk.titik.every(t => !t.nama && !t.id));

  for (const peran of ['PRINCIPAL', 'MANTRI', 'KEPALA_UNIT']) {
    const j = await panggil(token[peran], 'direksi');
    cek(`${peran} ditolak membuka halaman direksi`, !j.ok && /tidak berhak/.test(j.error));
  }
}

console.log('\n15. Berkas batas wilayah tersedia');
{
  const dasar = URL_API.replace(/\/api$/, '');
  for (const b of ['prov.json', 'kab.json', 'kec.json', 'desa-32.json']) {
    const r = await fetch(`${dasar}/peta/${b}`);
    const j = r.ok ? await r.json() : null;
    cek(`peta/${b} bisa diambil`, r.ok && j && (Array.isArray(j) ? j.length > 0 : Object.keys(j).length > 0));
  }
}

console.log('\n13. Indikator publik memakai angka sungguhan, bukan karangan');
{
  const ind = (await panggil(token.RM_CB, 'indikator')).hasil;
  cek('keempat indikator ada', ind.length === 4);
  cek('semuanya ditandai berasal dari sumber umum, bukan angka contoh',
    ind.every(i => i.keadaan === 'publik'));
  cek('tiap indikator punya judul sumber, tautan, dan tanggal akses',
    ind.every(i => i.sumber_judul && i.sumber_url.startsWith('https://') && i.tanggal_akses));
  cek('tiap indikator menyebut periodenya', ind.every(i => /20\d\d/.test(i.periode)));
  /* Penjaga supaya angka contoh lama tidak diam-diam kembali saat seed dibuat ulang. */
  const ikk = ind.find(i => i.kode === 'ikk');
  cek('angka keyakinan konsumen masuk akal sebagai indeks', ikk && ikk.nilai > 50 && ikk.nilai < 200);
}

console.log(`\n${lulus} lulus, ${gagal} gagal\n`);
process.exit(gagal ? 1 : 0);
