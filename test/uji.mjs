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
/* JPEG 1×1 piksel, untuk menguji foto bukti kunjungan. */
const FOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

const PIN = { PRINCIPAL: '417203', RM_CB: '528614', RO: '630925', KEPALA_UNIT: '741836', MANTRI: '852947', RISK: '963158', ADMIN: '174269' };
const MATRIKS = {
  PRINCIPAL:   { peta: 'penuh', pipeline: 'agregat', validasi: 'penuh',   kebocoran: 'tidak',   risiko: 'tidak' },
  RM_CB:       { peta: 'penuh', pipeline: 'penuh',   validasi: 'penuh',   kebocoran: 'agregat', risiko: 'penuh' },
  RO:          { peta: 'penuh', pipeline: 'penuh',   validasi: 'agregat', kebocoran: 'agregat', risiko: 'penuh' },
  /* Sejak audit 16 Nov 2026 unit kerja boleh mencatat cocok/tidak cocok untuk wilayahnya sendiri. */
  KEPALA_UNIT: { peta: 'penuh', pipeline: 'penuh',   validasi: 'penuh',   kebocoran: 'tidak',   risiko: 'agregat' },
  MANTRI:      { peta: 'penuh', pipeline: 'penuh',   validasi: 'penuh',   kebocoran: 'tidak',   risiko: 'agregat' },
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
  cek('RO ditolak saat memanggil id pelaku luar wilayah langsung', !coba.ok && /bisa Anda lihat/i.test(coba.error));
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

  /* Jalur lama tandaiKunjungan tidak membawa foto: menandai kunjungan baru lewat jalur ini ditolak,
     tetapi mengembalikan ke "belum" tetap boleh. */
  const prospek = (await panggil(token.KEPALA_UNIT, 'pipeline')).hasil.prospek;
  const pb = prospek.find(x => !x.sudah_dikunjungi), ps = prospek.find(x => x.sudah_dikunjungi);
  const tanpaFoto = await panggil(token.KEPALA_UNIT, 'tandaiKunjungan', pb.id, true);
  cek('menandai sudah didatangi tanpa foto lewat jalur lama ditolak', !tanpaFoto.ok && /Foto bukti/.test(tanpaFoto.error));
  const kembali = await panggil(token.KEPALA_UNIT, 'tandaiKunjungan', ps.id, false);
  cek('unit kerja bisa mengembalikan status ke belum', kembali.ok && kembali.hasil.sudah_dikunjungi === false);
  await panggil(token.KEPALA_UNIT, 'isiHasilKunjungan', ps.id, { sudah: true, foto: FOTO });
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
  for (const peran of ['RM_CB', 'RO']) {
    const kios = (await panggil(token[peran], 'pipeline', { lapisan: 'L2' })).hasil.prospek.slice(0, 3);
    let sama = kios.length > 0;
    for (const x of kios) sama &&= (await panggil(token[peran], 'pelaku', x.id)).hasil.pelaku.skor === x.skor;
    cek(`${peran}: skor di kartu sama dengan skor di Prioritas`, sama);
  }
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
  cek('PRINCIPAL ditolak saat memilih rantai lain', !tolak.ok && /bisa Anda lihat/i.test(tolak.error));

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
  cek('id pelaku rantai lain ditolak saat rantai lain sedang dibuka', !curi.ok && /bisa Anda lihat/i.test(curi.error));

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
  for (const b of ['prov.json', 'kab.json', 'indeks-jawa.json', 'kec/32.json', 'desa/3215.json']) {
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

console.log('\n16. Daftar kunjungan Mantri dan Kepala Unit');
{
  const k = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil;
  cek('daftar kunjungan terisi', k.item.length > 0 && k.insight.length > 20 && k.angka.length === 3);
  cek('daftar menggabungkan lebih dari satu rantai', new Set(k.item.map(x => x.rantai)).size >= 2);
  cek('anchor tidak masuk daftar kunjungan', k.item.every(x => x.lapisan !== 'L0'));
  cek('yang belum didatangi di atas', k.item.every((x, i, a) => i === 0 || a[i - 1].sudah <= x.sudah));
  cek('tiap baris punya alasan didahulukan', k.item.filter(x => !x.sudah).every(x => typeof x.alasan === 'string' && x.alasan.length > 5));

  for (const peran of ['RM_CB', 'RO', 'PRINCIPAL']) {
    const j = await panggil(token[peran], 'kunjunganSaya');
    cek(`${peran} tidak mendapat daftar kunjungan`, !j.ok);
  }

  const x = k.item.find(i => !i.sudah);
  const tanpaSudah = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: false, hasil: 'cocok' });
  cek('hasil ditolak bila belum ditandai sudah didatangi', !tanpaSudah.ok && /sudah didatangi/i.test(tanpaSudah.error));
  const tanpaAlasan = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, hasil: 'tidak_cocok' });
  cek('tidak cocok tanpa alasan ditolak', !tanpaAlasan.ok && /alasan/i.test(tanpaAlasan.error));
  const isi = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, foto: FOTO, hasil: 'tidak_cocok', alasan: k.alasanTidakCocok[0] });
  cek('Mantri bisa mencatat sudah didatangi dan tidak cocok', isi.ok && isi.hasil.sudah && isi.hasil.hasil === 'tidak_cocok');
  const ulang = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil.item.find(i => i.id === x.id);
  cek('hasilnya langsung terbaca di daftar', ulang.sudah && ulang.hasil === 'tidak_cocok' && ulang.alasanTidakCocok === k.alasanTidakCocok[0]);
  await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: false });

  const luar = (await panggil(token.RM_CB, 'direksi')).hasil.titik.find(t => t.provinsi === 'Jawa Timur' && t.lapisan !== 'L0');
  const curi = await panggil(token.MANTRI, 'isiHasilKunjungan', luar.id, { sudah: true });
  cek('Mantri ditolak mengisi hasil di luar wilayahnya', !curi.ok && /luar wilayah/i.test(curi.error));

  const r = (await panggil(token.KEPALA_UNIT, 'rekapUnit')).hasil;
  cek('Kepala Unit mendapat rekap per petugas', r.baris.length > 0 && r.baris.every(b => b.ditugaskan === b.sudah + b.belum));
  const unit = (await panggil(token.KEPALA_UNIT, 'kunjunganSaya')).hasil.item.length;
  cek('tugas + belum ditugaskan = jumlah calon nasabah unit (tidak terhitung ganda)',
    r.baris.reduce((s, b) => s + b.ditugaskan, 0) + r.belumDitugaskan === unit);
  const rm = await panggil(token.MANTRI, 'rekapUnit');
  cek('Mantri tidak bisa membuka rekap unit', !rm.ok);
}

console.log('\n18. Foto bukti kunjungan');
{
  const k = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil;
  const x = k.item.find(i => !i.sudah);
  const tanpa = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true });
  cek('menyimpan sudah didatangi tanpa foto ditolak', !tanpa.ok && /Foto bukti/.test(tanpa.error));
  const png = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, foto: 'data:image/png;base64,AAAA' });
  cek('foto selain JPEG ditolak', !png.ok && /JPEG/.test(png.error));
  const besar = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, foto: 'data:image/jpeg;base64,' + 'A'.repeat(800000) });
  cek('foto terlalu besar ditolak', !besar.ok && /terlalu besar/.test(besar.error));
  const ok = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, foto: FOTO });
  cek('dengan foto, kunjungan tersimpan', ok.ok && ok.hasil.sudah && ok.hasil.adaFoto);
  const baris = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil.item.find(i => i.id === x.id);
  cek('daftar kunjungan menandai ada foto', baris.sudah && baris.adaFoto);

  for (const peran of ['MANTRI', 'KEPALA_UNIT', 'ADMIN']) {
    const f = await panggil(token[peran], 'fotoKunjungan', x.id);
    cek(`${peran} bisa melihat foto bukti`, f.ok && f.hasil.data === FOTO && f.hasil.oleh);
  }
  await panggil(token.RM_CB, 'pilihRantai', baris.rantai);
  const kartuRm = (await panggil(token.RM_CB, 'pelaku', x.id)).hasil;
  cek('kartu RM CB menandai ada foto', kartuRm.adaFoto === true);
  cek('RM CB bisa melihat foto bukti', (await panggil(token.RM_CB, 'fotoKunjungan', x.id)).ok);
  await panggil(token.RM_CB, 'pilihRantai', 'R-PUPUK');
  for (const peran of ['PRINCIPAL', 'RISK']) {
    const f = await panggil(token[peran], 'fotoKunjungan', x.id);
    cek(`${peran} tidak bisa melihat foto bukti`, !f.ok && /tidak bisa melihat foto/.test(f.error));
  }
  const luar = (await panggil(token.RM_CB, 'direksi')).hasil.titik.find(t => t.provinsi === 'Jawa Timur' && t.lapisan !== 'L0');
  cek('foto usaha di luar wilayah tidak bisa dibuka Mantri', !(await panggil(token.MANTRI, 'fotoKunjungan', luar.id)).ok);

  const r = (await panggil(token.KEPALA_UNIT, 'rekapUnit')).hasil;
  cek('rekap unit menghitung kunjungan tanpa foto', r.baris.every(b => typeof b.tanpaFoto === 'number') && r.baris.some(b => b.tanpaFoto > 0));

  await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: false });
  const hilang = await panggil(token.MANTRI, 'fotoKunjungan', x.id);
  cek('mengembalikan ke belum menghapus fotonya', !hilang.ok && /Belum ada foto/.test(hilang.error));
}

console.log('\n17. Audit putaran 2: hak akses, angka, dan masukan');
{
  /* Anchor tidak melihat nilai prioritas dan status kunjungan BRI per usaha. */
  const pa = (await panggil(token.PRINCIPAL, 'peta')).hasil;
  cek('anchor: titik peta tanpa nilai prioritas dan tanpa status kunjungan',
    pa.titik.every(t => !('skor' in t) && !('sudah' in t)) && pa.pohon.every(t => !('skor' in t)));
  cek('anchor: jumlah sudah didatangi per kabupaten tetap ada', pa.perWilayah.every(w => typeof w.sudah === 'number'));
  const idAnchor = pa.titik.find(t => t.lapisan === 'L2').id;
  const ka = (await panggil(token.PRINCIPAL, 'pelaku', idAnchor)).hasil;
  cek('anchor: kartu tanpa nilai prioritas dan riwayat kunjungan',
    !('skor' in ka.pelaku) && !('sudah_dikunjungi' in ka.pelaku) && ka.rujukan === null && ka.kunjungan.length === 0);

  /* Pengelola risiko: kartu usaha yang ia lihat di Risiko terbuka; usaha lain tidak. */
  const rk = (await panggil(token.RISK, 'risiko')).hasil;
  const kr = await panggil(token.RISK, 'pelaku', rk.daftarPantau[0].id_pelaku);
  cek('Pengelola risiko bisa membuka kartu usaha di layar Risiko', kr.ok);
  const semuaId = (await panggil(token.RM_CB, 'peta')).hasil.titik.map(t => t.id);
  const tanpaCatatan = [];
  for (const id of semuaId.slice(0, 60)) {
    const j = await panggil(token.RISK, 'pelaku', id);
    if (!j.ok) tanpaCatatan.push(j.error);
  }
  cek('Pengelola risiko tidak bisa membuka sembarang kartu', tanpaCatatan.length > 0 && tanpaCatatan.every(e => /tidak terbuka/.test(e)));
  const v = (await panggil(token.RM_CB, 'validasi')).hasil.antrean[0];
  const rp = await panggil(token.RISK, 'putusValidasi', v.id_validasi, 'cocok');
  cek('Pengelola risiko tidak bisa memutus pencocokan', !rp.ok);
  cek('pesan penolakan tanpa kode peran dan kata modul', !/RISK|modul|agregat/.test(rp.error + kr.error + ((await panggil(token.MANTRI, 'direksi')).error)));

  /* Alasan hanya dari daftar baku. */
  const bebas = await panggil(token.RM_CB, 'putusValidasi', v.id_validasi, 'tidak_cocok', 'karangan sendiri');
  cek('alasan tidak cocok di luar daftar ditolak', !bebas.ok && /alasan/i.test(bebas.error));

  /* Kepala Unit membagi tugas; calon nasabah itu masuk daftar Mantri. */
  const kj = (await panggil(token.KEPALA_UNIT, 'kunjunganSaya')).hasil;
  cek('Kepala Unit menerima daftar petugas unit', Array.isArray(kj.petugasUnit) && kj.petugasUnit.includes('Pengguna Mantri (contoh)'));
  const mantriSebelum = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil.item.map(x => x.id);
  const kosong = kj.item.find(x => !x.petugas && !mantriSebelum.includes(x.id));
  const tg = await panggil(token.KEPALA_UNIT, 'tugaskan', kosong.id, 'Pengguna Mantri (contoh)');
  const mantriSesudah = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil.item.map(x => x.id);
  cek('setelah ditugaskan, calon nasabah muncul di daftar Mantri', tg.ok && mantriSesudah.includes(kosong.id));
  const tgM = await panggil(token.MANTRI, 'tugaskan', kosong.id, 'Pengguna Mantri (contoh)');
  cek('Mantri tidak bisa membagi tugas', !tgM.ok);
  const tgAsing = await panggil(token.KEPALA_UNIT, 'tugaskan', kosong.id, 'Orang Luar');
  cek('petugas di luar unit ditolak', !tgAsing.ok);

  /* Lewat tenggat sama di Kunjungan dan Rekap. */
  const kj2 = (await panggil(token.KEPALA_UNIT, 'kunjunganSaya')).hasil, rk2 = (await panggil(token.KEPALA_UNIT, 'rekapUnit')).hasil;
  cek('lewat tenggat sama di Kunjungan dan Rekap unit',
    kj2.item.filter(x => x.lewat).length === rk2.baris.reduce((s, b) => s + b.lewat, 0));

  /* Pengaturan dibatasi ke nilai wajar. */
  for (const [k, n] of [['tenggat_kunjungan', '-5'], ['bobot_volume', '1000'], ['prioritas_hijau', '500']]) {
    const s = await panggil(token.ADMIN, 'simpanPengaturan', k, n);
    cek(`pengaturan ${k} = ${n} ditolak`, !s.ok && /antara/.test(s.error));
  }
  await panggil(token.ADMIN, 'simpanPengaturan', 'tampilkan_pin_masuk', '0');
  cek('daftar PIN bisa dimatikan Admin', (await panggil(null, 'daftarPin')).hasil.length === 0);
  await panggil(token.ADMIN, 'simpanPengaturan', 'tampilkan_pin_masuk', '1');
  cek('daftar PIN tampil lagi setelah dinyalakan', (await panggil(null, 'daftarPin')).hasil.length === 7);

  /* Tebakan PIN dibatasi. Dijalankan paling akhir karena mengunci alamat penguji 15 menit. */
  let terkunci = false;
  for (let i = 0; i < 12; i++) {
    const m = await panggil(null, 'masuk', String(900000 + i));
    if (!m.ok && /Terlalu banyak/.test(m.error)) { terkunci = true; break; }
  }
  cek('tebakan PIN ke-11 dari alamat yang sama ditolak', terkunci);
}

console.log(`\n${lulus} lulus, ${gagal} gagal\n`);
process.exit(gagal ? 1 : 0);
