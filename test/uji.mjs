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
  /* Rantai pupuk memakai istilah resmi PUD dan PPTS (keputusan Rafi 18 Nov 2026). */
  cek('saringan lapisan menyaring', satu.prospek.length > 0 && satu.prospek.every(p => p.kode_lapisan === 'PUD'));
  /* Temuan 16 Nov: tombol saringan dulu mengirim label ("Kios"), server mencari kode ("L2"),
     jadi hasilnya selalu kosong. Pakai nilai persis seperti yang dikirim tombolnya. */
  for (const pil of d.pilihan.lapisan) {
    const h = (await panggil(token.RM_CB, 'pipeline', { lapisan: pil.lapisan })).hasil;
    cek(`tombol saringan "${pil.kode}" menemukan calon nasabahnya`,
      h.prospek.length > 0 && h.prospek.every(p => p.lapisan === pil.lapisan));
  }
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
  cek('tangga alat transaksi memakai sebutan rantai pupuk (PUD, PPTS)', d.tangga.some(t => t.kode === 'PUD') && d.tangga.some(t => t.kode === 'PPTS'));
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
  cek('kelima rantai terisi calon nasabah', d.kartu.filter(k => !/^Uji Anchor/.test(k.anchor)).every(k => k.terpetakan > 50));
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
  /* Mentoring 4 (9 Des 2026): kartu angka diganti kotak Status calon nasabah (fungsi resume). */
  cek('satu kalimat kesimpulan, tanpa kartu angka yang beririsan', d.angka.length === 0 && d.insight.length > 40);
  cek('corong lima tahap, menurun', d.corong.length === 5
    && d.corong.every((c, i) => i === 0 || d.corong[i - 1].nilai >= c.nilai));
  cek('tahapan berhenti di penilaian layak, semua terisi (tanpa rekening dan debitur)',
    d.corong.every(c => c.nilai !== null) && d.corong[4].tahap === 'Dinilai layak' && !d.corong.some(c => /rekening|debitur/i.test(c.tahap)));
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

console.log('\n19. Tambah data: rantai baru, unggah daftar anchor, temuan lapangan, GPS, unit dan petugas');
{
  /* Dekat Unit Cilamaya (-6.258, 107.496), supaya unggahan jatuh ke unit Kepala Unit dan Mantri contoh. */
  const KARAWANG = { kabupaten_kota: 'Kabupaten Karawang', provinsi: 'Jawa Barat', lat: -6.25, lng: 107.51 };
  const anchor = 'Uji Anchor ' + Date.now().toString(36);
  await panggil(token.RM_CB, 'pilihRantai', 'R-PUPUK');
  const jauh = (await panggil(token.RM_CB, 'pipeline')).hasil.prospek.find(p => !/Karawang/.test(p.wilayah));

  const tolak1 = await panggil(token.MANTRI, 'buatRantai', { anchor, sektor: 'Uji', l1: 'A', l2: 'B', l3: 'C', kantorPusat: KARAWANG });
  cek('Mantri tidak bisa membuat rantai', !tolak1.ok);
  const tolak2 = await panggil(token.RO, 'unggahDaftar', 'R-PUPUK', [{ jenis: 'Distributor', nama: 'x', ...KARAWANG }]);
  cek('Kantor wilayah tidak bisa mengunggah daftar', !tolak2.ok);
  const tolak3 = await panggil(token.RM_CB, 'tambahUnit', { nama: 'Uji', kantorCabang: 'Uji', tempat: KARAWANG });
  cek('RM CB tidak bisa menambah unit', !tolak3.ok);
  const tanpaTempat = await panggil(token.RM_CB, 'buatRantai', { anchor, sektor: 'Uji', l1: 'Agen', l2: 'Toko', l3: 'Warung', kantorPusat: {} });
  cek('rantai baru tanpa kantor pusat ditolak', !tanpaTempat.ok && /kabupaten/.test(tanpaTempat.error));

  const r = await panggil(token.RM_CB, 'buatRantai', { anchor, sektor: 'Barang uji', satuan: 'karton', l1: 'Agen', l2: 'Toko', l3: 'Warung', kantorPusat: KARAWANG });
  cek('RM CB membuat rantai baru', r.ok && r.hasil.id);
  const kembar = await panggil(token.RM_CB, 'buatRantai', { anchor, sektor: 'x', l1: 'Agen', l2: 'Toko', l3: 'Warung', kantorPusat: KARAWANG });
  cek('anchor yang sama tidak bisa dibuat dua kali', !kembar.ok && /sudah ada/.test(kembar.error));
  const idR = r.hasil.id;

  const berkas = [
    { jenis: 'Warung', nama: 'Warung Uji Satu', induk: 'Toko Uji', alamat: 'Jl. Uji 3', ...KARAWANG },
    { jenis: 'Toko', nama: 'Toko Uji', induk: 'Agen Uji', belanja: '2,5', kali_belanja: '4', tahun_berdiri: '2015', ...KARAWANG },
    { jenis: 'agen', nama: 'Agen Uji', belanja: '1.250', ...KARAWANG },
    { jenis: 'Pabrik', nama: 'Salah Jenis', ...KARAWANG },
    { jenis: 'Toko', nama: 'Toko Yatim', induk: 'Agen Tidak Ada', ...KARAWANG },
    { jenis: 'Warung', nama: 'Warung Uji Satu', induk: 'Toko Uji', ...KARAWANG },
  ];
  const pra = (await panggil(token.RM_CB, 'unggahDaftar', idR, berkas)).hasil;
  cek('pratinjau: 3 siap, 2 bermasalah, 1 dobel dilewati', pra && pra.siap === 3 && pra.jumlahMasalah === 2 && pra.jumlahDilewati === 1);
  cek('pratinjau menyebut nomor baris di berkas', pra && pra.masalah.some(m => m.no === 5 && /Pabrik/.test(m.alasan)) && pra.masalah.some(m => m.no === 6 && /Agen Tidak Ada/.test(m.alasan)));
  cek('pratinjau tidak menyimpan apa-apa', !pra.simpan);
  const kosongDulu = (await panggil(token.RM_CB, 'pilihRantai', idR)).hasil;
  cek('rantai baru masih kosong sebelum disimpan', kosongDulu.jumlahPelaku === 1);

  const sim = (await panggil(token.RM_CB, 'unggahDaftar', idR, berkas, true)).hasil;
  cek('simpan: 3 usaha masuk', sim && sim.simpan && sim.siap === 3);
  const pip = (await panggil(token.RM_CB, 'pipeline')).hasil;
  const agen = pip.prospek.find(p => p.nama === 'Agen Uji'), toko = pip.prospek.find(p => p.nama === 'Toko Uji');
  cek('usaha unggahan muncul di Prioritas rantai itu', pip.prospek.length === 3 && agen && toko);
  cek('angka belanja dibaca gaya Indonesia (2,5 dan 1.250)', toko.volume_ton === 2.5 && agen.volume_ton === 1250);
  const ulang = (await panggil(token.RM_CB, 'unggahDaftar', idR, berkas.slice(0, 3), true)).hasil;
  cek('unggah ulang: yang sudah ada dilewati, tidak dobel', ulang.siap === 0 && ulang.jumlahDilewati === 3);
  const besar = await panggil(token.RM_CB, 'unggahDaftar', idR, Array(501).fill(berkas[0]));
  cek('lebih dari 500 baris ditolak', !besar.ok && /500/.test(besar.error));

  const pa = await panggil(token.PRINCIPAL, 'pilihRantai', idR);
  cek('anchor lain tidak bisa membuka rantai baru ini', !pa.ok);
  const ku = (await panggil(token.KEPALA_UNIT, 'kunjunganSaya')).hasil;
  cek('usaha unggahan diserahkan ke unit terdekat (Cilamaya)', ku.item.some(x => x.nama === 'Warung Uji Satu' && x.lokasi === 'perkiraan'));

  /* Temuan lapangan */
  const pil = (await panggil(token.MANTRI, 'pilihanTemuan')).hasil;
  const rPil = pil.rantai.find(x => x.id === idR);
  cek('pilihan temuan memuat rantai baru beserta toko di unit', rPil && rPil.indukL3.some(p => p.nama === 'Toko Uji'));
  const tanpaFoto = await panggil(token.MANTRI, 'tambahTemuan', { rantai: idR, lapisan: 'L3', nama: 'Warung Temuan', alamat: 'Gg. Uji' });
  cek('temuan lapangan tanpa foto ditolak', !tanpaFoto.ok && /Foto/.test(tanpaFoto.error));
  const gpsBuruk = await panggil(token.MANTRI, 'tambahTemuan', { rantai: idR, lapisan: 'L3', nama: 'Warung Temuan', alamat: 'Gg. Uji', foto: FOTO,
    gps: { lat: -6.3, lng: 107.3, akurasi: 900 } });
  cek('GPS yang kurang tepat ditolak dengan pesan jelas', !gpsBuruk.ok && /kurang tepat/.test(gpsBuruk.error));
  const tm = await panggil(token.MANTRI, 'tambahTemuan', { rantai: idR, lapisan: 'L3', nama: 'Warung Temuan', alamat: 'Gg. Uji', foto: FOTO,
    induk: rPil.indukL3.find(p => p.nama === 'Toko Uji').id, gps: { lat: -6.301, lng: 107.302, akurasi: 12 } });
  cek('Mantri mencatat temuan lapangan', tm.ok);
  const ks = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil.item.find(x => x.id === tm.hasil?.id);
  cek('temuan masuk daftar Mantri: sudah didatangi, ada foto, titik GPS', ks && ks.sudah && ks.adaFoto && ks.temuan && ks.lokasi === 'gps');
  cek('temuan menunggu diputus di Pencocokan (perlu ditinjau)', ks && ks.hasil === 'perlu_ditinjau');
  const dobelTemuan = await panggil(token.MANTRI, 'tambahTemuan', { rantai: idR, lapisan: 'L3', nama: 'Warung Temuan', alamat: 'x', foto: FOTO });
  cek('temuan yang sudah ada tidak bisa dicatat dua kali', !dobelTemuan.ok && /sudah ada/.test(dobelTemuan.error));

  /* Tandai lokasi dengan GPS */
  const w = ku.item.find(x => x.nama === 'Warung Uji Satu');
  const lokRM = await panggil(token.RM_CB, 'simpanLokasi', w.id, { lat: -6.3, lng: 107.3, akurasi: 10 });
  cek('RM CB tidak menandai lokasi lapangan', !lokRM.ok);
  const lokLuar = await panggil(token.KEPALA_UNIT, 'simpanLokasi', jauh.id, { lat: -6.3, lng: 107.3, akurasi: 10 });
  const lok = await panggil(token.KEPALA_UNIT, 'simpanLokasi', w.id, { lat: -6.3005, lng: 107.3005, akurasi: 15 });
  const sesudah = (await panggil(token.KEPALA_UNIT, 'kunjunganSaya')).hasil.item.find(x => x.id === w.id);
  cek('Kepala Unit menandai lokasi usaha di unitnya dengan GPS', lok.ok && sesudah.lokasi === 'gps' && Math.abs(sesudah.lat + 6.3005) < 1e-6);
  cek('lokasi usaha di luar unit tidak bisa ditandai', !lokLuar.ok && /di luar wilayah/.test(lokLuar.error));

  /* Admin: unit dan petugas */
  const nUnit = 'Uji ' + Date.now().toString(36);
  const un = await panggil(token.ADMIN, 'tambahUnit', { nama: nUnit, kantorCabang: 'Karawang', tempat: KARAWANG });
  cek('Admin menambah unit (nama dan KC dilengkapi otomatis)', un.ok && un.hasil.nama === 'Unit ' + nUnit && un.hasil.kantorCabang === 'KC Karawang');
  const pt = await panggil(token.ADMIN, 'tambahPetugas', { nama: 'Mantri ' + nUnit, peran: 'MANTRI', unit: 'Unit ' + nUnit });
  cek('Admin menambah Mantri dan mendapat PIN enam angka', pt.ok && /^\d{6}$/.test(pt.hasil.pin));
  const masukBaru = await panggil(null, 'masuk', pt.hasil.pin);
  const sayaBaru = masukBaru.ok ? (await panggil(masukBaru.hasil.token, 'saya')).hasil : null;
  cek('petugas baru bisa masuk dan langsung terikat ke unitnya', sayaBaru && sayaBaru.peran === 'MANTRI' && sayaBaru.lingkup === 'Unit ' + nUnit);
  const namaKembar = await panggil(token.ADMIN, 'tambahPetugas', { nama: 'Mantri ' + nUnit, peran: 'MANTRI', unit: 'Unit ' + nUnit });
  cek('nama petugas tidak boleh kembar', !namaKembar.ok && /sudah dipakai/.test(namaKembar.error));
  const kuDua = await panggil(token.ADMIN, 'tambahPetugas', { nama: 'Kepala Kedua', peran: 'KEPALA_UNIT', unit: 'Unit Cilamaya' });
  cek('satu unit hanya punya satu Kepala Unit', !kuDua.ok && /sudah punya Kepala Unit/.test(kuDua.error));
  const du = (await panggil(token.ADMIN, 'daftarUnit')).hasil;
  cek('daftar unit memuat unit baru beserta petugasnya', du.unit.some(x => x.nama_unit === 'Unit ' + nUnit && x.petugas === 1));
  await panggil(token.RM_CB, 'pilihRantai', 'R-PUPUK');
}

console.log('\n20. Riwayat telat bayar di layar Risiko (pengganti kolektibilitas)');
{
  await panggil(token.RISK, 'pilihRantai', 'R-PUPUK');
  const r = (await panggil(token.RISK, 'risiko')).hasil;
  cek('telat bayar: lima kelompok menjumlah ke usaha yang punya pinjaman',
    r.telat && r.telat.perKelompok.length === 5 && r.telat.perKelompok.reduce((s, k) => s + k.jumlah, 0) === r.telat.punyaPinjaman && r.telat.punyaPinjaman > 0);
  cek('telat bayar: tidak ada lagi istilah kolektibilitas', !JSON.stringify(r).match(/[Kk]olektibilitas|Kol [1-5]|SLIK/));
  cek('telat bayar: sebagian besar tepat waktu', r.telat.perKelompok[0].jumlah > r.telat.punyaPinjaman / 2);
  cek('telat bayar: daftar hanya yang telat, yang terlama di atas',
    r.telat.daftar.every(x => x.hari > 0) && r.telat.daftar.every((x, i, a) => i === 0 || a[i - 1].hari >= x.hari));
  cek('telat bayar: yang memburuk dari periode lalu ditandai', r.telat.memburuk === r.telat.daftar.filter(x => x.memburuk).length);
  cek('telat bayar disebut di kalimat kesimpulan bila ada yang lebih dari 30 hari', !r.telat.lebih30 || /telat bayar/.test(r.insight));
  const ku = (await panggil(token.KEPALA_UNIT, 'risiko')).hasil;
  cek('Kepala Unit hanya melihat telat bayar usaha di unitnya', ku.telat.punyaPinjaman < r.telat.punyaPinjaman);
  const pr = await panggil(token.PRINCIPAL, 'risiko');
  cek('anchor tidak bisa membuka telat bayar (layar Risiko tertutup)', !pr.ok);
  const contoh = r.telat.daftar[0];
  const unggah = (await panggil(token.RISK, 'unggahTelatBayar', '2026-12', [
    { nama: contoh.nama, kabupaten_kota: contoh.wilayah, hari_telat: '45', sisa_pinjaman: '12.500.000' },
    { nama: 'Usaha Tidak Ada', kabupaten_kota: 'Karawang', hari_telat: '3' }])).hasil;
  cek('unggah telat bayar: pratinjau mencocokkan nama dan kabupaten', unggah.cocok === 1 && unggah.jumlahTidak === 1 && !unggah.simpan);
  const ditolak = await panggil(token.MANTRI, 'unggahTelatBayar', '2026-12', [{ nama: 'x', kabupaten_kota: 'y', hari_telat: 1 }]);
  cek('Mantri tidak bisa mengunggah telat bayar', !ditolak.ok);
}

console.log('\n22. Mentoring 17 Nov: siapa mengerjakan, mengawasi, memutus');
{
  const PIN_CABANG = '385160', PIN_RMC = '296481', PIN_PL2 = '517742';
  token.CABANG = await masuk(PIN_CABANG);
  token.RM_CABANG = await masuk(PIN_RMC);
  const sayaC = (await panggil(token.CABANG, 'saya')).hasil;
  cek('peran baru Pimpinan Cabang masuk dengan lingkup cabangnya', sayaC.peran === 'CABANG' && sayaC.lingkup === 'KC Karawang');
  const kc = (await panggil(token.CABANG, 'kunjunganSaya')).hasil;
  const ku = (await panggil(token.KEPALA_UNIT, 'kunjunganSaya')).hasil;
  cek('Pimpinan Cabang melihat lebih banyak dari satu unit', kc.item.length > ku.item.length);
  const rmc = (await panggil(token.RM_CABANG, 'kunjunganSaya')).hasil;
  cek('RM cabang melihat kios/toko cabangnya', rmc.item.length > 0 && rmc.item.every(x => x.lapisan === 'L2' || x.petugas === 'Pengguna RM Cabang (contoh)'));

  /* tiga nama */
  const l3 = ku.item.find(x => x.lapisan === 'L3');
  cek('tiap usaha punya pengawas dan pemutus', ku.item.every(x => x.pengawas && x.pemutus));
  cek('usaha paling bawah diawasi dan diputus Kepala Unit', l3.pengawas === 'Pengguna Kepala Unit' && l3.pemutus === 'Pengguna Kepala Unit');
  const l2 = kc.item.find(x => x.lapisan === 'L2');
  cek('kios diawasi dan diputus Pimpinan Cabang', l2.pemutus === 'Pengguna Pimpinan Cabang');

  /* penugasan bertingkat */
  const kuL2 = ku.item.find(x => x.lapisan === 'L2' && !x.bolehBagi);
  if (kuL2) {
    const salah = await panggil(token.KEPALA_UNIT, 'tugaskan', kuL2.id, 'Pengguna Mantri (contoh)');
    cek('Kepala Unit tidak membagi kios (itu Pimpinan Cabang)', !salah.ok && /Pimpinan Cabang/.test(salah.error));
  }
  const kiosKosong = kc.item.find(x => x.lapisan === 'L2' && !x.petugas) || l2;
  const bagi = await panggil(token.CABANG, 'tugaskan', kiosKosong.id, 'Pengguna RM Cabang (contoh)');
  cek('Pimpinan Cabang menugaskan kios ke RM cabang', bagi.ok);
  const rmc2 = (await panggil(token.RM_CABANG, 'kunjunganSaya')).hasil;
  cek('kios itu langsung masuk daftar RM cabang', rmc2.item.some(x => x.id === kiosKosong.id && x.petugas === 'Pengguna RM Cabang (contoh)'));
  const salah2 = await panggil(token.CABANG, 'tugaskan', l3.id, 'Pengguna Mantri (contoh)');
  cek('Pimpinan Cabang tidak membagi usaha paling bawah (itu Kepala Unit)', !salah2.ok);

  /* penilaian layak dan pemeriksaan silang */
  const m = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil;
  const x = m.item.find(i => i.sudah && i.milikSaya && i.lapisan === 'L3') || m.item.find(i => i.sudah);
  const tanpaAlasan = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, layak: false });
  cek('tidak layak tanpa alasan ditolak', !tanpaAlasan.ok && /alasan/.test(tanpaAlasan.error));
  const lainPendek = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, layak: false, alasanLayak: 'Lainnya: x' });
  cek('alasan "lainnya" terlalu pendek ditolak', !lainPendek.ok && /minimal/.test(lainPendek.error));
  const nilaiOk = await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, layak: false, alasanLayak: 'Lainnya: usaha sedang direnovasi dua bulan' });
  cek('Mantri menilai tidak layak dengan alasan isian bebas', nilaiOk.ok);
  const per = (await panggil(token.KEPALA_UNIT, 'pemeriksaan')).hasil;
  cek('penilaian masuk antrean pemutus (Kepala Unit)', per.antrean.some(a => a.id === x.id && a.status === 'menunggu' && /^Lainnya: /.test(a.alasan)));
  const lembar = (await panggil(token.KEPALA_UNIT, 'lembarPeriksa', x.id)).hasil;
  cek('lembar periksa memuat semua sumber berdampingan',
    lembar && 'daftarAnchor' in lembar && 'kunjungan' in lembar && 'pencocokan' in lembar && 'telatBayar' in lembar && 'potensi' in lembar && 'riwayatPetugas' in lembar && lembar.bolehPutus);
  const cekKosong = await panggil(token.KEPALA_UNIT, 'putusPenilaian', x.id, 'cek_ulang', {});
  cek('minta cek ulang tanpa pertanyaan ditolak', !cekKosong.ok);
  await panggil(token.KEPALA_UNIT, 'putusPenilaian', x.id, 'cek_ulang', { catatan: 'Mohon dicek lagi apakah renovasinya sudah selesai.' });
  const m2 = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil;
  const x2 = m2.item.find(i => i.id === x.id);
  cek('permintaan cek ulang muncul di daftar Mantri, paling atas', x2.cekUlang && m2.item[0].cekUlang);
  await panggil(token.MANTRI, 'isiHasilKunjungan', x.id, { sudah: true, layak: false, alasanLayak: 'usaha belum cukup lama' });
  const ubahTanpa = await panggil(token.KEPALA_UNIT, 'putusPenilaian', x.id, 'ubah', {});
  cek('mengubah penilaian tanpa alasan ditolak', !ubahTanpa.ok);
  const ubah = await panggil(token.KEPALA_UNIT, 'putusPenilaian', x.id, 'ubah', { catatan: 'Sudah dicek ke anchor, belanjanya rutin dan besar.' });
  const lembar2 = (await panggil(token.KEPALA_UNIT, 'lembarPeriksa', x.id)).hasil;
  cek('pemutus mengubah penilaian; penilaian awal petugas tetap tercatat', ubah.ok && lembar2.penilaian.status === 'diubah'
    && lembar2.penilaian.layak === true && lembar2.penilaian.layakAwal === false);
  const luar = await panggil(token.CABANG, 'putusPenilaian', x.id, 'sahkan', {});
  cek('Pimpinan Cabang tidak memutus usaha paling bawah', !luar.ok);

  /* kinerja petugas */
  const kin = (await panggil(token.KEPALA_UNIT, 'kinerja')).hasil;
  cek('kinerja per petugas memuat rasio layak dan perubahan oleh pemutus', kin.baris.length > 1 && kin.baris.every(b => 'porsiLayak' in b && 'porsiDiubah' in b && 'porsiGps' in b));
  cek('petugas yang hampir selalu menilai tidak layak diberi tanda janggal',
    kin.baris.some(b => b.petugas === 'Petugas Lapangan 3' && b.tanda.some(t => /tidak layak/.test(t))));
  const kinMantri = await panggil(token.MANTRI, 'kinerja');
  cek('Mantri tidak membuka kinerja rekan', !kinMantri.ok);

  /* rupiah potensi dan verifikasi klaim */
  const d = (await panggil(token.RM_CB, 'direksi')).hasil;
  const stD = (await panggil(token.RM_CB, 'resume')).hasil.status;
  cek('Ringkasan Eksekutif: status "Belum ada petugas" dan rupiah potensi', stD.tanpa.n > 0 && stD.casa > 0 && d.potensi.total > 0 && d.perRantai.every(r => 'rpBelum' in r));
  cek('potensi klaim dihitung terpisah dari nilai terverifikasi', d.potensi.jumlahKlaim >= 1 && d.potensi.klaim > 0);
  const p = (await panggil(token.RM_CB, 'pipeline')).hasil;
  cek('Prioritas ringkas per cabang dengan unit di dalamnya', p.perCabang.length > 0 && p.perCabang.every(c => Array.isArray(c.units) && 'rp' in c && 'tanpaPetugas' in c));
  const ver = (await panggil(token.CABANG, 'pemeriksaan')).hasil;
  cek('klaim janggal (lebih dari 3 kali nilai tengah) ditandai di antrean verifikasi', ver.verifikasi.filter(v => v.janggal).length >= 3);
  const v1 = ver.verifikasi[0];
  const verKosong = await panggil(token.CABANG, 'verifikasiPotensi', v1.id, 5000000, '');
  cek('verifikasi tanpa dasar ditolak', !verKosong.ok);
  const verOk = await panggil(token.CABANG, 'verifikasiPotensi', v1.id, 5000000, 'Dicek ke daftar penebusan anchor bulan lalu.');
  const ver2 = (await panggil(token.CABANG, 'pemeriksaan')).hasil;
  cek('sesudah diverifikasi, klaim keluar dari antrean', verOk.ok && !ver2.verifikasi.some(v => v.id === v1.id));

  /* usulan dari bawah oleh RM cabang */
  const pil = (await panggil(token.RM_CABANG, 'pilihanTemuan')).hasil;
  cek('RM cabang boleh mengusulkan usaha seukuran distributor', pil.lapisanBoleh.includes('L1'));
  const usul = await panggil(token.RM_CABANG, 'tambahTemuan', { rantai: 'R-PUPUK', lapisan: 'L1', nama: 'PT Usulan Lapangan Uji', alamat: 'Jl. Uji 1',
    foto: FOTO, nilaiRp: '20.000.000.000', gps: { lat: -6.25, lng: 107.51, akurasi: 10 } });
  cek('RM cabang mengusulkan distributor dengan klaim potensi', usul.ok);
  const verRM = (await panggil(token.RM_CB, 'pemeriksaan')).hasil;
  cek('usulan seukuran distributor diverifikasi RM Corporate Banking, ditandai janggal', verRM.verifikasi.some(v => v.id === usul.hasil.id && v.janggal));

  /* akun terkendali */
  const ak = (await panggil(token.ADMIN, 'daftarAkun')).hasil;
  const pl2 = ak.akun.find(a => a.nama === 'Petugas Lapangan 2');
  cek('akun yang berlaku kurang dari 14 hari ditandai "akan habis"', pl2.status === 'akan habis');
  cek('akun petugas lama berstatus nonaktif dan tidak bisa masuk',
    ak.akun.some(a => a.nama === 'Petugas Lama' && a.status === 'nonaktif') && !(await panggil(null, 'masuk', '840375')).ok);
  const tokenPl2 = await masuk(PIN_PL2);
  const non = await panggil(token.ADMIN, 'ubahAkun', pl2.id, 'nonaktif', { alasan: 'pindah tugas' });
  const sesiPl2 = await panggil(tokenPl2, 'kunjunganSaya');
  cek('menonaktifkan akun langsung memutus sesinya yang masih terbuka', non.ok && !sesiPl2.ok);
  cek('akun nonaktif tidak bisa masuk', !(await panggil(null, 'masuk', PIN_PL2)).ok);
  const pt = (await panggil(token.KEPALA_UNIT, 'kunjunganSaya')).hasil.petugasUnit;
  cek('petugas nonaktif tidak bisa diberi tugas', !pt.includes('Petugas Lapangan 2 (contoh)'));
  const akt = await panggil(token.ADMIN, 'ubahAkun', pl2.id, 'aktifkan', {});
  cek('mengaktifkan lagi memperpanjang masa berlaku', akt.ok && akt.hasil.berlakuSampai > new Date().toISOString().slice(0, 10) && (await panggil(null, 'masuk', PIN_PL2)).ok);
  const akC = (await panggil(token.CABANG, 'daftarAkun')).hasil;
  const unitKC = new Set(akC.units.map(x => x.nama_unit));
  cek('Pimpinan Cabang hanya mengelola petugas cabangnya',
    akC.akun.length > 0 && akC.units.every(x => x.kantor_cabang === 'KC Karawang') && akC.akun.every(a => a.cabang === 'KC Karawang' || unitKC.has(a.unit)));
  const akM = await panggil(token.MANTRI, 'daftarAkun');
  cek('Mantri tidak mengelola akun', !akM.ok);

  /* wilayah kerja */
  const wk = (await panggil(token.ADMIN, 'wilayahKerja')).hasil;
  const kec = wk.wilayah.find(w => w.kecamatan && w.calon > 0 && w.nama_unit === 'Unit Tempuran');
  if (kec) {
    const pindah = await panggil(token.ADMIN, 'pindahWilayah', kec.kabupaten_kota, kec.kecamatan, 'Unit Jatisari');
    cek('memindah satu kecamatan ke unit lain memindah semua usahanya', pindah.ok && pindah.hasil.dipindah === kec.calon);
    await panggil(token.ADMIN, 'pindahWilayah', kec.kabupaten_kota, kec.kecamatan, 'Unit Tempuran');
  }
  cek('satu kecamatan hanya dimiliki satu unit', new Set(wk.wilayah.map(w => w.kabupaten_kota + '|' + w.kecamatan)).size === wk.wilayah.length);

  /* resume */
  const rk = (await panggil(token.KEPALA_UNIT, 'resume')).hasil;
  cek('resume empat baris untuk Kepala Unit', rk.baris.length === 4 && rk.baris[1].label === 'Belum ada petugas');
  const ra = (await panggil(token.PRINCIPAL, 'resume')).hasil;
  cek('resume anchor tanpa nama petugas', ra.baris.length === 4 && !JSON.stringify(ra).match(/Mantri|Petugas|Kepala/));
  const rg = (await panggil(token.PRINCIPAL, 'ringkasan')).hasil;
  cek('anchor melihat persen jaringan yang sudah didatangi per tingkat', rg.perLapisan.slice(1).every(l => 'porsiDidatangi' in l && 'layak' in l));
  const pins = (await panggil(null, 'daftarPin')).hasil;
  cek('daftar PIN di halaman masuk hanya akun contoh utama', pins.length === 9);
}

console.log('\n21. Audit 17 Nov: kartu angka berpembanding dan batas putusan anchor');
{
  const d = (await panggil(token.RM_CB, 'direksi')).hasil;
  cek('Ringkasan Eksekutif: laju kunjungan dengan pembanding pekan sebelumnya', d.laju && 'kini' in d.laju && 'lalu' in d.laju && /pekan sebelumnya/.test(d.insight));
  cek('Ringkasan Eksekutif: tanggal data disertakan', /^\d{4}-\d{2}-\d{2}$/.test(d.dataPer));
  const p = (await panggil(token.RM_CB, 'pipeline')).hasil;
  cek('Prioritas: kartu "Kantor BRI" diganti terlambat dikunjungi', !p.angka.some(a => a.nama === 'Kantor BRI') && p.angka.some(a => a.nama === 'Terlambat dikunjungi'));
  await panggil(token.PRINCIPAL, 'pilihRantai', 'R-PUPUK');
  const v = (await panggil(token.PRINCIPAL, 'validasi')).hasil;
  cek('anchor hanya diberi satu alasan: bukan jaringan resmi', v.alasanTersedia.length === 1 && v.alasanTersedia[0] === 'bukan jaringan resmi anchor');
  const antre = v.antrean && v.antrean[0];
  if (antre) {
    const salah = await panggil(token.PRINCIPAL, 'putusValidasi', antre.id_validasi, 'tidak_cocok', 'usaha tidak aktif lagi');
    cek('anchor tidak bisa memakai alasan lapangan', !salah.ok && /jaringan resminya/.test(salah.error));
  }
}

console.log('\nMentoring 4 (9 Des 2026): status tanpa irisan, penugasan bertingkat, potensi, catatan Risk');
{
  const tCB = await masuk('385160'), tRMC = await masuk('296481');
  /* Tiga kelompok status tidak beririsan dan menjumlah ke total, untuk setiap peran bank. */
  for (const [nama, t] of [['Pimpinan Cabang', tCB], ['Kepala Unit', token.KEPALA_UNIT], ['Mantri', token.MANTRI], ['RM CB', token.RM_CB]]) {
    const st = (await panggil(t, 'resume')).hasil.status;
    cek(`status ${nama}: belum ada petugas + ada petugas + sudah = total`, st.tanpa.n + st.tugas.n + st.sudah.n === st.total && st.tugas.lewat <= st.tugas.n);
  }
  const kc = (await panggil(tCB, 'kunjunganSaya')).hasil;
  const stCB = (await panggil(tCB, 'resume')).hasil.status;
  cek('status cabang sama dengan daftar Kunjungan cabang', kc.item.length === stCB.total && kc.item.filter(x => !x.sudah && !x.petugas).length === stCB.tanpa.n);
  const rkc = (await panggil(tCB, 'rekapCabang')).hasil.baris;
  cek('tabel Rekap cabang menjumlah ke status cabang', rkc.reduce((a, b) => a + b.calon, 0) === stCB.total && rkc.reduce((a, b) => a + b.tanpa, 0) === stCB.tanpa.n);
  cek('tidak ada usaha yang sudah didatangi tanpa petugas', kc.item.every(x => !x.sudah || x.petugas));

  /* Pimpinan Cabang: kios ke RM Cabang atau ke unit, tidak langsung ke Mantri. */
  const kios = kc.item.filter(x => x.bolehBagi && !x.petugas && !x.keUnit);
  const keM = await panggil(tCB, 'tugaskan', kios[0].id, 'Pengguna Mantri (contoh)');
  cek('Pimpinan Cabang tidak menugaskan kios langsung ke Mantri', !keM.ok && /unit/.test(keM.error));
  const keU = await panggil(tCB, 'tugaskan', kios[0].id, 'unit:Unit Cilamaya');
  cek('Pimpinan Cabang menyerahkan kios ke unit', keU.ok && keU.hasil.unit === 'Unit Cilamaya' && keU.hasil.petugas === null);
  const keLuar = await panggil(tCB, 'tugaskan', kios[1].id, 'unit:Unit Entah');
  cek('unit di luar cabang ditolak', !keLuar.ok);
  const isiKosong = await panggil(token.KEPALA_UNIT, 'isiHasilKunjungan', kios[0].id, { sudah: true });
  cek('isian kunjungan terkunci selama belum ada petugas', !isiKosong.ok && /petugas/i.test(isiKosong.error));
  const ku = (await panggil(token.KEPALA_UNIT, 'kunjunganSaya')).hasil;
  const diUnit = ku.item.find(x => x.id === kios[0].id);
  cek('kios yang diserahkan muncul di Kunjungan unit dan boleh dibagi Kepala Unit', diUnit && diUnit.bolehBagi && !diUnit.petugas);
  const keMantri = await panggil(token.KEPALA_UNIT, 'tugaskan', kios[0].id, 'Pengguna Mantri (contoh)');
  const mt = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil.item;
  cek('Kepala Unit menunjuk Mantri, kios masuk daftar Mantri', keMantri.ok && mt.some(x => x.id === kios[0].id && x.milikSaya));
  const rekan = await panggil(tRMC, 'isiHasilKunjungan', kios[0].id, { sudah: true });
  cek('hanya petugas yang ditugaskan yang mengisi kunjungan', !rekan.ok);

  /* Potensi CASA dan pinjaman: boleh kosong, angka wajar, tercatat siapa yang mengisi. */
  const pot = await panggil(token.KEPALA_UNIT, 'simpanPotensi', kios[0].id, '25000000', '150000000');
  const sesudah = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil.item.find(x => x.id === kios[0].id);
  cek('potensi CASA dan pinjaman tersimpan', pot.ok && sesudah.potensiCasa === 25e6 && sesudah.potensiPinjaman === 150e6);
  cek('potensi negatif ditolak', !(await panggil(token.KEPALA_UNIT, 'simpanPotensi', kios[0].id, '-5', null)).ok);
  cek('Pengelola risiko tidak mengisi potensi', !(await panggil(token.RISK, 'simpanPotensi', kios[0].id, '1', '1')).ok);

  /* Catatan risiko hanya oleh tim Risk, dalam cabangnya. */
  await panggil(token.RISK, 'pilihRantai', 'R-PUPUK');
  const cari = (await panggil(token.RISK, 'cariUsahaRisiko', 'tani')).hasil;
  const ct = await panggil(token.RISK, 'catatRisiko', cari[0].id, 'kol_dpk', 'angsuran November belum dibayar');
  const rr = (await panggil(token.RISK, 'risiko')).hasil;
  const baru = rr.daftarPantau.find(p => p.id_pelaku === cari[0].id && p.jenis === 'kol_dpk');
  cek('tim Risk mencatat risiko satu nasabah, tampil dengan pencatat dan tanggal', ct.ok && baru && baru.oleh && baru.dicatat);
  cek('jenis Lainnya wajib keterangan', !(await panggil(token.RISK, 'catatRisiko', cari[0].id, 'lainnya', '')).ok);
  cek('Mantri tidak bisa mencatat risiko', !(await panggil(token.MANTRI, 'catatRisiko', cari[0].id, 'percaloan', 'x')).ok);
  cek('Kepala Unit tidak bisa mencatat risiko', !(await panggil(token.KEPALA_UNIT, 'catatRisiko', cari[0].id, 'percaloan', 'x')).ok);
  const cb = await panggil(token.RISK, 'cabutRisiko', baru.id);
  cek('tim Risk mencabut catatannya', cb.ok && !(await panggil(token.RISK, 'risiko')).hasil.daftarPantau.some(p => p.id === baru.id));
}

console.log('\n23. Masukan Mantri (12 Des 2026): jatuh tempo, tutup dari daftar, ubah alamat, koreksi titik');
{
  const hari = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
  const KU = token.KEPALA_UNIT, M = token.MANTRI, MANTRI = 'Pengguna Mantri (contoh)';
  const ku = (await panggil(KU, 'kunjunganSaya')).hasil;
  const milikM = ku.item.filter(x => x.lapisan === 'L3' && x.bolehBagi && !x.sudah && x.petugas === MANTRI);

  /* Jatuh tempo tampil sebagai tanggal, dan cocok dengan label terlambat. */
  const m0 = (await panggil(M, 'kunjunganSaya')).hasil;
  const bertugas = m0.item.filter(x => !x.sudah);
  /* Sebagian rujukan di data contoh tidak punya tanggal penugasan; tombol Tugaskan selalu mencatatnya. */
  cek('tugas yang punya tanggal penugasan punya tanggal jatuh tempo',
    bertugas.some(x => x.jatuhTempo) && bertugas.every(x => x.jatuhTempo === null ? x.ditugaskan === null : /^\d{4}-\d{2}-\d{2}$/.test(x.jatuhTempo)));
  cek('terlambat = sisa hari negatif', bertugas.every(x => x.lewat === (x.sisaHari < 0) || x.penutupan?.status === 'menunggu'));
  cek('yang sudah didatangi tidak punya jatuh tempo', m0.item.filter(x => x.sudah).every(x => x.jatuhTempo === null));

  /* Kepala Unit mengisi tanggal target. */
  const a = milikM.find(x => x.lewat) || milikM[0];
  const salahTgl = await panggil(KU, 'tugaskan', a.id, MANTRI, hari(-3));
  cek('tanggal target sebelum hari ini ditolak', !salahTgl.ok && /antara hari ini/.test(salahTgl.error));
  const jauhTgl = await panggil(KU, 'tugaskan', a.id, MANTRI, hari(90));
  cek('tanggal target lebih dari 60 hari ditolak', !jauhTgl.ok);
  const tg = await panggil(KU, 'tugaskan', a.id, MANTRI, hari(5));
  const sa = (await panggil(M, 'kunjunganSaya')).hasil.item.find(x => x.id === a.id);
  cek('tanggal target dari Kepala Unit dipakai sebagai jatuh tempo', tg.ok && sa.jatuhTempo === hari(5) && sa.targetPimpinan && !sa.lewat && sa.sisaHari === 5);
  await panggil(KU, 'tugaskan', a.id, MANTRI, '');
  const sb = (await panggil(M, 'kunjunganSaya')).hasil.item.find(x => x.id === a.id);
  cek('target dikosongkan: kembali ke tenggat bawaan', !sb.targetPimpinan && sb.jatuhTempo !== hari(5));

  /* Dialihkan ke orang lain: hitungan diulang dari hari ini. */
  const lain = (ku.petugasUnit || []).find(n => n !== MANTRI);
  const lewatLama = milikM.find(x => x.lewat && x.id !== a.id);
  if (lain && lewatLama) {
    await panggil(KU, 'tugaskan', lewatLama.id, lain);
    const st = (await panggil(KU, 'kunjunganSaya')).hasil.item.find(x => x.id === lewatLama.id);
    cek('dialihkan ke petugas lain: tidak langsung terlambat', !st.lewat && st.ditugaskan === new Date().toISOString().slice(0, 10));
    await panggil(KU, 'tugaskan', lewatLama.id, MANTRI);
  } else cek('ada petugas kedua dan tugas terlambat untuk menguji pengalihan', false);
  const kj = (await panggil(KU, 'kunjunganSaya')).hasil, rk = (await panggil(KU, 'rekapUnit')).hasil;
  cek('terlambat tetap sama di Kunjungan dan Rekap unit', kj.item.filter(x => x.lewat).length === rk.baris.reduce((s, b) => s + b.lewat, 0));

  /* Ubah alamat dan nama. */
  const ub = await panggil(M, 'ubahDataUsaha', a.id, { alamat: 'Jl. Pindahan Baru No. 7, Desa Contoh' });
  const sc = (await panggil(M, 'kunjunganSaya')).hasil.item.find(x => x.id === a.id);
  cek('Mantri yang ditugaskan bisa mengubah alamat', ub.ok && sc.alamat === 'Jl. Pindahan Baru No. 7, Desa Contoh');
  cek('alamat terlalu pendek ditolak', !(await panggil(M, 'ubahDataUsaha', a.id, { alamat: 'Jl' })).ok);
  const bukanTugas = ku.item.find(x => x.lapisan === 'L3' && x.petugas && x.petugas !== MANTRI);
  if (bukanTugas) cek('Mantri tidak bisa mengubah data tugas rekannya', !(await panggil(M, 'ubahDataUsaha', bukanTugas.id, { alamat: 'Jl. Coba No. 1, Desa X' })).ok);
  cek('peran pimpinan di luar lapangan tidak bisa mengubah data usaha', !(await panggil(token.RM_CB, 'ubahDataUsaha', a.id, { alamat: 'Jl. Coba No. 1, Desa X' })).ok);

  /* Usul tutup: menunggu, tidak terlambat, lalu disahkan Kepala Unit. */
  const t = milikM.find(x => x.lewat && x.id !== a.id) || milikM.find(x => x.id !== a.id);
  cek('alasan tutup di luar daftar ditolak', !(await panggil(M, 'usulTutup', t.id, { alasan: 'malas' })).ok);
  const us = await panggil(M, 'usulTutup', t.id, { alasan: 'pemilik meninggal dunia', catatan: 'kata tetangga, sebulan lalu' });
  const sd = (await panggil(M, 'kunjunganSaya')).hasil.item.find(x => x.id === t.id);
  cek('usulan Mantri menunggu pengesahan', us.ok && us.hasil.status === 'menunggu' && sd.penutupan?.status === 'menunggu');
  cek('selama menunggu tidak dihitung terlambat', sd && !sd.lewat);
  cek('Mantri tidak bisa mengesahkan usulannya sendiri', !(await panggil(M, 'putusTutup', t.id, true)).ok);
  cek('menolak tanpa alasan ditolak', !(await panggil(KU, 'putusTutup', t.id, false, '')).ok);
  const sah = await panggil(KU, 'putusTutup', t.id, true);
  const m1 = (await panggil(M, 'kunjunganSaya')).hasil, k1 = (await panggil(KU, 'kunjunganSaya')).hasil;
  cek('sesudah disahkan, keluar dari daftar Mantri dan Kepala Unit', sah.ok && !m1.item.some(x => x.id === t.id) && !k1.item.some(x => x.id === t.id));
  cek('yang ditutup tampil di daftar Ditutup Kepala Unit', k1.ditutup.some(x => x.id === t.id && x.alasan === 'pemilik meninggal dunia'));
  const peta = (await panggil(M, 'kunjunganSaya', { peta: true })).hasil;
  cek('yang ditutup tidak tampil di peta wilayah', !peta.item.some(x => x.id === t.id));
  cek('kunjungan untuk usaha yang ditutup ditolak', !(await panggil(M, 'isiHasilKunjungan', t.id, { sudah: true, foto: FOTO })).ok);
  const st = (await panggil(KU, 'resume')).hasil.status;
  cek('status unit tetap utuh: tiga kelompok = total', st.tanpa.n + st.tugas.n + st.sudah.n === st.total && st.total === k1.item.length);
  cek('Mantri tidak bisa membuka lagi yang sudah disahkan', !(await panggil(M, 'bukaTutup', t.id)).ok);
  const buka = await panggil(KU, 'bukaTutup', t.id);
  cek('Kepala Unit membuka lagi: kembali ke daftar Mantri', buka.ok && (await panggil(M, 'kunjunganSaya')).hasil.item.some(x => x.id === t.id));

  /* Ditolak: kembali normal, catatannya terlihat Mantri. Lalu Mantri membatalkan usulan keduanya. */
  await panggil(M, 'usulTutup', t.id, { alasan: 'usaha sudah tutup' });
  const tolak = await panggil(KU, 'putusTutup', t.id, false, 'Usahanya masih buka, saya lewat kemarin');
  const se = (await panggil(M, 'kunjunganSaya')).hasil.item.find(x => x.id === t.id);
  cek('usulan ditolak: Mantri melihat catatan penolakan', tolak.ok && se.penutupan?.status === 'ditolak' && /masih buka/.test(se.penutupan.catatanPemutus));
  await panggil(M, 'usulTutup', t.id, { alasan: 'menolak dikunjungi' });
  const batal = await panggil(M, 'bukaTutup', t.id);
  cek('Mantri bisa membatalkan usulannya yang masih menunggu', batal.ok);
  const lgs = await panggil(KU, 'usulTutup', t.id, { alasan: 'data ganda dengan usaha lain' });
  cek('Kepala Unit menutup langsung sah', lgs.ok && lgs.hasil.status === 'disahkan');
  await panggil(KU, 'bukaTutup', t.id);

  /* Koreksi titik dari Google Maps. */
  const tm = await panggil(M, 'simpanLokasi', a.id, { lat: -6.31, lng: 107.31 }, { manual: true });
  const sf = (await panggil(M, 'kunjunganSaya')).hasil.item.find(x => x.id === a.id);
  cek('koordinat tempelan disimpan sebagai manual', tm.ok && sf.lokasi === 'manual' && sf.lat === -6.31);
  cek('koordinat tertukar (bujur dulu) ditolak dengan petunjuk', !(await panggil(M, 'simpanLokasi', a.id, { lat: 107.31, lng: -6.31 }, { manual: true })).ok);
  await panggil(M, 'simpanLokasi', a.id, { lat: -6.3101, lng: 107.3101, akurasi: 12 });
  const tanpaTegas = await panggil(M, 'simpanLokasi', a.id, { lat: -6.32, lng: 107.32 }, { manual: true });
  cek('titik GPS tidak ditimpa titik manual tanpa ditegaskan', !tanpaTegas.ok && /GPS/.test(tanpaTegas.error));
  const tegas = await panggil(M, 'simpanLokasi', a.id, { lat: -6.32, lng: 107.32 }, { manual: true, timpaGps: true });
  cek('titik GPS bisa ditimpa bila ditegaskan', tegas.ok && tegas.hasil.lokasi === 'manual');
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
  cek('Pengelola risiko tidak bisa membuka sembarang kartu', tanpaCatatan.length > 0 && tanpaCatatan.every(e => /tidak terbuka|di luar/.test(e)));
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
  /* Kepala Unit membagi usaha paling bawah; kios dibagi Pimpinan Cabang (mentoring 17 Nov 2026).
     Mantri sudah melihat semua usaha paling bawah di unitnya, jadi yang diuji: nama petugasnya berganti. */
  const kosong = kj.item.find(x => x.lapisan === 'L3' && x.bolehBagi && x.petugas !== 'Pengguna Mantri (contoh)');
  const tg = await panggil(token.KEPALA_UNIT, 'tugaskan', kosong.id, 'Pengguna Mantri (contoh)');
  const mantriSesudah = (await panggil(token.MANTRI, 'kunjunganSaya')).hasil.item;
  cek('setelah ditugaskan, calon nasabah muncul di daftar Mantri sebagai miliknya',
    tg.ok && mantriSesudah.some(x => x.id === kosong.id && x.petugas === 'Pengguna Mantri (contoh)' && x.milikSaya));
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
  /* Minimal tujuh akun contoh; bagian 19 bisa menambah petugas baru. */
  cek('daftar PIN tampil lagi setelah dinyalakan', (await panggil(null, 'daftarPin')).hasil.length >= 7);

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
