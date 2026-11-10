/* Uji aturan hak akses dan perhitungan. Jalankan server dulu, lalu: node test/uji.mjs */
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
  const sah = ['Kota Jakarta Pusat', 'Kota Jakarta Utara', 'Kota Jakarta Barat', 'Kota Jakarta Selatan', 'Kota Jakarta Timur'];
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
  cek('PRINCIPAL tidak menerima daftar tugas', p.tugas === undefined && p.semua === undefined);
  cek('PRINCIPAL tetap menerima funnel agregat', Array.isArray(p.funnel) && p.funnel.length === 5);
}

console.log('\n4. Lingkup Mantri dan Kepala Unit');
{
  const m = (await panggil(token.MANTRI, 'pipeline')).hasil;
  cek('MANTRI hanya melihat rujukan yang ditugaskan kepadanya',
    m.semua.length > 0 && m.semua.every(r => r.mantri === 'Dedi Haryanto'));
  const k = (await panggil(token.KEPALA_UNIT, 'pipeline')).hasil;
  cek('KEPALA_UNIT hanya melihat unitnya', k.semua.every(r => r.unit === 'Unit Cempaka Putih'));
  const e = (await panggil(token.KEPALA_UNIT, 'risiko')).hasil;
  cek('KEPALA_UNIT mendapat daftar pelaku bersinyal di unitnya', Array.isArray(e.daftarPantau));
}

console.log('\n5. Modul D dan indeks berantai menunggu akses data');
{
  const d = (await panggil(token.RISK, 'kebocoran')).hasil;
  cek('porsi kanal BRI tidak diisi angka', d.porsiPerLapisan.every(p => p.porsi === null));
  const e = (await panggil(token.RISK, 'risiko')).hasil;
  cek('indeks berantai tidak dihitung sebagian', e.indeks.nilai === null && e.indeks.keadaan === 'tunggu');
  cek('tiga komponen indeks menunggu data', e.komponen.filter(k => k.keadaan === 'tunggu').length === 3);
}

console.log('\n6. Ambang tersimpan di basis data, bukan di kode');
{
  const awal = (await panggil(token.RM_CB, 'validasi')).hasil;
  await panggil(token.ADMIN, 'simpanPengaturan', 'ambang_cocok', '60');
  const sesudah = (await panggil(token.RM_CB, 'validasi')).hasil;
  cek('menurunkan ambang menambah jumlah klaim cocok',
    sesudah.hitung[0].jumlah > awal.hitung[0].jumlah);
  await panggil(token.ADMIN, 'simpanPengaturan', 'ambang_cocok', '90');
  const pulih = (await panggil(token.RM_CB, 'validasi')).hasil;
  cek('nilai kembali seperti semula', pulih.hitung[0].jumlah === awal.hitung[0].jumlah);
  const tolak = await panggil(token.RM_CB, 'simpanPengaturan', 'ambang_cocok', '10');
  cek('non-admin ditolak mengubah pengaturan', !tolak.ok);
}

console.log('\n7. Jejak akses tercatat');
{
  const sebelum = (await panggil(token.ADMIN, 'jejak')).hasil.length;
  await panggil(token.RM_CB, 'peta');
  const sesudah = (await panggil(token.ADMIN, 'jejak')).hasil;
  cek('pembukaan layar beridentitas menambah jejak', sesudah.length > sebelum || sebelum >= 200);
  cek('jejak memuat peran dan jumlah pelaku', sesudah[0].peran && sesudah[0].jumlah > 0);
}

console.log('\n8. Status pipeline turunan dan riwayat');
{
  const p = (await panggil(token.MANTRI, 'pipeline')).hasil;
  const t = p.tugas[0];
  if (!t) { cek('ada tugas untuk diuji', false); }
  else {
    const d = (await panggil(token.MANTRI, 'tambahKunjungan', t.id_rujukan, { hasil: 'bertemu_pemilik', catatan: 'uji' })).hasil;
    cek('kunjungan berhasil mengubah tahap menjadi dikunjungi', d.status_pipeline === 'dikunjungi');
    const mundur = (await panggil(token.MANTRI, 'ubahTahap', t.id_rujukan, 'dirujuk', 'uji mundur')).hasil;
    cek('tahap mundur tidak menghapus riwayat', mundur.status_pipeline === 'dirujuk' && mundur.riwayat.length >= 3);
    cek('riwayat kunjungan tetap tersimpan', mundur.kunjungan.length >= 1);
    const tolak = await panggil(token.MANTRI, 'ubahTahap', t.id_rujukan, 'rekening_dibuka');
    cek('tahap bersumber sistem bank ditolak', !tolak.ok);
  }
}

console.log(`\n${lulus} lulus, ${gagal} gagal\n`);
process.exit(gagal ? 1 : 0);
