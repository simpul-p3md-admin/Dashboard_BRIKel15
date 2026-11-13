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
  const sah = ['Kota Jakarta Pusat', 'Kota Jakarta Utara', 'Kota Jakarta Barat', 'Kota Jakarta Selatan',
    'Kota Jakarta Timur', 'Kota Depok', 'Kota Bekasi', 'Kota Tangerang'];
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
  cek('saringan lapisan menyaring', satu.prospek.every(p => p.kode_lapisan === 'PUD'));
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
  cek('tangga alat transaksi memakai istilah PUD/PPTS', d.tangga.some(t => t.kode === 'PUD') && d.tangga.some(t => t.kode === 'PPTS'));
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
  cek('kartu PUD memuat multiplier seluruh keturunan', d.multiplier.seluruh >= d.multiplier.langsung && d.multiplier.langsung > 0);
  cek('kartu memuat jaringan langsung', Array.isArray(d.anak) && d.anak.length === d.multiplier.langsung);
  cek('kartu memuat mutu usaha', d.pelaku.volume_pembelian_ton > 0 && d.pelaku.lama_usaha > 0);
}

console.log(`\n${lulus} lulus, ${gagal} gagal\n`);
process.exit(gagal ? 1 : 0);
