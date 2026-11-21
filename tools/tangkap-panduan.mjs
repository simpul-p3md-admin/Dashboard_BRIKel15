/* Tangkapan layar untuk PDF panduan pengguna (06_naskah/panduan/).
     node tools/tangkap-panduan.mjs [alamat]
   Pelaksana difoto di HP, pimpinan di laptop. Jalankan ke basis data yang baru diisi ulang,
   supaya tidak ada jejak tes di gambar. */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ALAMAT = process.argv[2] || 'http://localhost:8080';
const KELUAR = resolve(process.cwd(), '..', '06_naskah', 'grafik', 'panduan');
mkdirSync(KELUAR, { recursive: true });

const PIN = { PRINCIPAL: '417203', RM_CB: '528614', RO: '630925', KEPALA_UNIT: '741836', MANTRI: '852947', RISK: '963158', ADMIN: '174269',
  CABANG: '385160', RM_CABANG: '296481' };
/* GPS tiruan di dekat Unit Cilamaya, untuk tangkapan "Tandai lokasi di sini". */
const HP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  geolocation: { latitude: -6.2552, longitude: 107.5013, accuracy: 9 }, permissions: ['geolocation'] };
const LAPTOP = { viewport: { width: 1366, height: 820 }, deviceScaleFactor: 1.5 };

const peramban = await chromium.launch();
const lipat = (p) => p.evaluate(() => { for (const d of document.querySelectorAll('details.cara')) d.open = false; });

async function sesi(peran, perangkat) {
  const ctx = await peramban.newContext(perangkat);
  const p = await ctx.newPage();
  p.on('pageerror', e => console.log(`!! ${peran}: ${e.message}`));
  await p.goto(ALAMAT, { waitUntil: 'networkidle' });
  await p.evaluate(() => localStorage.clear());
  await p.goto(ALAMAT, { waitUntil: 'networkidle' });
  if (peran === 'MASUK') return p;
  await p.fill('#pin', PIN[peran]);
  await p.click('#btnMasuk');
  await p.waitForSelector('#isi h1.hal', { timeout: 20000 });
  await lipat(p);
  await p.waitForTimeout(800);
  return p;
}
async function buka(p, layar, tunggu = 900) {
  await p.evaluate(l => window.buka(l), layar);
  await p.waitForSelector('#isi h1.hal');
  await lipat(p);
  await p.waitForTimeout(tunggu);
}
const tutupLembar = (p) => p.evaluate(() => document.querySelector('#modalWadah .sheet-head button')?.click());
async function foto(p, nama, opsi = {}) {
  await p.screenshot({ path: join(KELUAR, nama + '.png'), ...opsi });
  console.log('  ' + nama + '.png');
}

/* Masuk */
{
  const p = await sesi('MASUK', HP);
  await foto(p, '00-masuk-hp');
  await p.context().close();
}

/* Mantri */
{
  const p = await sesi('MANTRI', HP);
  await foto(p, '10-mantri-kunjungan');
  await p.evaluate(() => { const d = document.querySelector('details.cara'); if (d) d.open = true; });
  await p.waitForTimeout(300);
  await foto(p, '11-mantri-cara-membaca');
  await lipat(p);
  await p.evaluate(() => window.scrollTo(0, document.querySelector('.seg-tab').getBoundingClientRect().top + scrollY - 70));
  await p.waitForTimeout(300);
  await foto(p, '10b-mantri-daftar');
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.click('.kj');
  await p.waitForSelector('.hk');
  await p.waitForTimeout(500);
  await foto(p, '12a-mantri-lembar-awal');
  await p.click('.hk [data-s="1"]');
  await p.waitForTimeout(300);
  await foto(p, '12-mantri-lembar');
  /* Gambar contoh papan nama ilustrasi, bukan foto sungguhan. */
  await p.setInputFiles('.hk [data-berkas]', join(process.cwd(), 'tools', 'foto-contoh.png'));
  await p.waitForSelector('.hk-foto img');
  await p.click('.hk [data-h="tidak_cocok"]');
  await p.waitForTimeout(300);
  await p.evaluate(() => document.querySelector('.hk-foto')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(300);
  await foto(p, '13-mantri-tidak-cocok');
  await p.evaluate(() => document.querySelector('#sheetIsi details.lk-rinci')?.setAttribute('open', ''));
  await p.evaluate(() => document.querySelector('.lk-kenapa')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(300);
  await foto(p, '13b-mantri-rincian');
  /* pilih alasan, lalu langkah penilaian layak / tidak layak */
  const namaUsaha = await p.evaluate(() => document.querySelector('#modalWadah .sheet-head b')?.innerText);
  await p.click('.hk [data-a]');
  await p.waitForTimeout(200);
  await p.click('.hk [data-l="0"]');
  await p.waitForTimeout(200);
  await p.click('.hk [data-al]');
  await p.waitForTimeout(200);
  await p.evaluate(() => [...document.querySelectorAll('.hk-jd')].find(e => /Layak dibiayai/.test(e.innerText))?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(300);
  await foto(p, '13e-mantri-layak');
  await p.click('.hk-simpan');
  await p.waitForTimeout(1500);
  await p.evaluate(() => document.querySelector('[data-sk="sudah"]')?.click());
  await p.waitForTimeout(800);
  await foto(p, '13d-mantri-tab-sudah');
  await p.evaluate(n => [...document.querySelectorAll('.kj')].find(e => e.innerText.includes(n))?.click(), namaUsaha);
  await p.waitForSelector('.hk');
  await p.click('[data-lihat]');
  await p.waitForSelector('.hk-foto-tempat img');
  await p.waitForTimeout(400);
  await foto(p, '13c-mantri-foto-tersimpan');
  await tutupLembar(p);
  await p.evaluate(() => document.querySelector('[data-sk="belum"]')?.click());
  await p.waitForTimeout(600);
  /* Tandai lokasi dengan GPS dari lembar kunjungan */
  await p.click('.kj');
  await p.waitForSelector('.lk-lokasi button');
  await p.evaluate(() => document.querySelector('#lkLokasi')?.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(300);
  await foto(p, '18a-mantri-lokasi-perkiraan');
  await p.click('.lk-lokasi button');
  await p.waitForSelector('.lk-lokasi .ok');
  await p.waitForTimeout(400);
  await foto(p, '18-mantri-lokasi-gps');
  await tutupLembar(p);
  await p.waitForTimeout(3000);   // tunggu pemberitahuan "Lokasi usaha tersimpan" hilang
  /* Usaha temuan lapangan */
  await p.click('#kjTemuan');
  await p.waitForSelector('#tmRantai');
  await p.fill('#tmNama', 'Poktan Sri Mulya');
  await p.fill('#tmAlamat', 'Dusun Sukaraja RT 02, Desa Sukamulya');
  await p.fill('#tmNilai', '2.500.000');
  await p.click('#tmGps');
  await p.waitForSelector('.tm-gps .ok');
  await p.setInputFiles('#tmBerkas', join(process.cwd(), 'tools', 'foto-contoh.png'));
  await p.waitForSelector('.hk-foto img');
  await p.evaluate(() => document.querySelector('#sheetIsi')?.scrollTo(0, 0));
  await p.waitForTimeout(400);
  await foto(p, '17-mantri-temuan');
  await p.evaluate(() => document.querySelector('#tmSimpan')?.scrollIntoView({ block: 'end' }));
  await p.waitForTimeout(300);
  await foto(p, '17b-mantri-temuan-bawah');
  await tutupLembar(p);
  await buka(p, 'peta', 6000);
  await foto(p, '14-mantri-peta');
  await p.evaluate(() => document.querySelector('.pi-legenda')?.scrollIntoView({ block: 'end' }));
  await p.waitForTimeout(400);
  await foto(p, '14b-mantri-peta-legenda');
  await p.evaluate(() => document.querySelector('#btnIstilah').click());
  await p.waitForTimeout(600);
  await foto(p, '15-istilah');
  await tutupLembar(p);
  await p.evaluate(() => document.querySelector('#btnProfil').click());
  await p.waitForTimeout(600);
  await foto(p, '16-profil');
  await p.context().close();
}

/* Kepala Unit */
{
  const p = await sesi('KEPALA_UNIT', HP);
  await foto(p, '20-kaunit-kunjungan');
  await p.evaluate(() => document.querySelector('#kjSemua')?.click());
  await p.waitForTimeout(600);
  await p.evaluate(() => { const el = [...document.querySelectorAll('.kj')].find(e => /belum ada petugas/.test(e.innerText)); el && el.click(); });
  await p.waitForSelector('#lkTugas', { timeout: 5000 }).catch(() => {});
  await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelector('#lkTugas')?.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(300);
  await foto(p, '22-kaunit-tugaskan');
  await tutupLembar(p);
  await buka(p, 'rekap');
  await foto(p, '21-kaunit-rekap');
  await buka(p, 'pemeriksaan');
  await foto(p, '24-kaunit-pemeriksaan');
  await p.click('[data-periksa]');
  await p.waitForSelector('.lp-grid');
  await p.waitForTimeout(600);
  await foto(p, '25-kaunit-lembar-periksa');
  await p.evaluate(() => document.querySelector('.lp-aksi')?.scrollIntoView({ block: 'end' }));
  await p.waitForTimeout(300);
  await foto(p, '25b-kaunit-putusan');
  await tutupLembar(p);
  await buka(p, 'kinerja');
  await foto(p, '26-kaunit-kinerja', { fullPage: true });
  await p.context().close();
}

/* Pimpinan Cabang */
{
  const p = await sesi('CABANG', LAPTOP);
  await foto(p, '80-cabang-rekap', { fullPage: true });
  await buka(p, 'kunjungan');
  await foto(p, '81-cabang-kunjungan');
  await buka(p, 'pemeriksaan');
  await foto(p, '82-cabang-pemeriksaan');
  await p.click('[data-periksa]');
  await p.waitForSelector('.lp-grid');
  await p.waitForTimeout(600);
  await foto(p, '83-cabang-lembar-periksa');
  await tutupLembar(p);
  await p.click('[data-tp="verifikasi"]');
  await p.waitForTimeout(800);
  await foto(p, '84-cabang-verifikasi');
  await p.click('[data-periksa]');
  await p.waitForSelector('.lp-grid');
  await p.waitForTimeout(600);
  await foto(p, '85-cabang-verifikasi-lembar');
  await tutupLembar(p);
  await buka(p, 'kinerja');
  await foto(p, '86-cabang-kinerja');
  await buka(p, 'akun');
  await foto(p, '87-cabang-akun');
  await p.click('[data-ak="nonaktif"]');
  await p.waitForTimeout(600);
  await foto(p, '88-cabang-nonaktif');
  await tutupLembar(p);
  await p.context().close();
}

/* RM Cabang */
{
  const p = await sesi('RM_CABANG', HP);
  await foto(p, '90-rmcab-kunjungan');
  await p.click('#kjTemuan');
  await p.waitForSelector('#tmRantai');
  await p.click('[data-lp="L1"]');
  await p.waitForTimeout(300);
  await p.fill('#tmNama', 'CV Tani Makmur Cilamaya');
  await p.fill('#tmAlamat', 'Jl. Raya Cilamaya 41, Karawang');
  await p.fill('#tmNilai', '180.000.000');
  await p.evaluate(() => document.querySelector('#sheetIsi')?.scrollTo(0, 0));
  await p.waitForTimeout(400);
  await foto(p, '91-rmcab-temuan');
  await tutupLembar(p);
  await p.context().close();
}

/* Kepala Unit: peta */
{
  const p = await sesi('KEPALA_UNIT', HP);
  await buka(p, 'peta', 6000);
  await foto(p, '23-kaunit-peta');
  await p.context().close();
}

/* Kantor wilayah */
{
  const p = await sesi('RO', LAPTOP);
  await p.waitForTimeout(7000);
  await foto(p, '30-ro-semua-rantai');
  await p.evaluate(() => document.querySelector('.dx-peta')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(500);
  await foto(p, '30b-ro-semua-rantai-bawah');
  await buka(p, 'pipeline');
  await foto(p, '31a-ro-prioritas-atas');
  await p.click('.tabel-kantor tr[data-kantor].klik');
  await p.waitForTimeout(800);
  await foto(p, '31b-ro-prioritas-unit');
  await p.click('.tabel-kantor tr[data-unit].klik');
  await p.waitForTimeout(800);
  await foto(p, '31-ro-prioritas');
  await p.evaluate(() => document.querySelector('tr.isi-kantor [data-p]')?.click());
  await p.waitForTimeout(1500);
  await foto(p, '33-ro-kartu');
  await tutupLembar(p);
  await buka(p, 'validasi');
  await foto(p, '32-ro-pencocokan');
  await buka(p, 'peta', 6000);
  await foto(p, '34-ro-peta');
  await buka(p, 'ringkasan');
  await foto(p, '35-ro-ringkasan');
  await buka(p, 'risiko');
  await foto(p, '36-ro-risiko');
  await buka(p, 'pemeriksaan');
  await foto(p, '37-ro-pemeriksaan');
  await buka(p, 'kinerja');
  await foto(p, '38-ro-kinerja');
  await p.context().close();
}

/* RM Corporate Banking */
{
  const p = await sesi('RM_CB', LAPTOP);
  await p.waitForTimeout(7000);
  await foto(p, '40-rmcb-direksi');
  await foto(p, '40a-kepala-halaman', { clip: { x: 0, y: 0, width: 1366, height: 120 } });
  await p.evaluate(() => document.querySelector('.dx-peta')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(500);
  await foto(p, '40b-rmcb-direksi-bawah');
  const semen = await p.$('.pi-saring [data-sr="R-SEMEN"]');
  if (semen) { await semen.click(); await p.waitForTimeout(5000); }
  await p.evaluate(() => document.querySelector('.dx-peta')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(800);
  await foto(p, '41-rmcb-peta-semen');
  await p.evaluate(() => document.querySelector('#btnRantai')?.click());
  await p.waitForTimeout(700);
  await foto(p, '42a-rmcb-pindah-rantai');
  await tutupLembar(p);
  await buka(p, 'rantai');
  await foto(p, '42-rmcb-pilih-rantai');
  await buka(p, 'ringkasan');
  await foto(p, '43-rmcb-ringkasan');
  await buka(p, 'peta', 6000);
  await foto(p, '44-rmcb-peta-rantai');
  await buka(p, 'risiko');
  await foto(p, '47-rmcb-risiko');
  await buka(p, 'validasi');
  await foto(p, '45-rmcb-pencocokan');
  await p.click('[data-tolak]');
  await p.waitForTimeout(600);
  await foto(p, '45b-rmcb-alasan');
  await tutupLembar(p);
  await buka(p, 'pipeline');
  await p.click('.tabel-kantor tr[data-kantor].klik');
  await p.waitForTimeout(600);
  await p.click('.tabel-kantor tr[data-unit].klik');
  await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelector('tr.isi-kantor [data-p]')?.click());
  await p.waitForTimeout(1500);
  await foto(p, '46-rmcb-kartu');
  await tutupLembar(p);
  await buka(p, 'pemeriksaan');
  await foto(p, '49-rmcb-verifikasi');
  await p.context().close();
}

/* Pengelola risiko */
{
  const p = await sesi('RISK', LAPTOP);
  await p.waitForTimeout(7000);
  await foto(p, '52-risk-direksi');
  await buka(p, 'pipeline');
  await foto(p, '53-risk-prioritas');
  await buka(p, 'validasi');
  await foto(p, '54-risk-pencocokan');
  await buka(p, 'risiko');
  await p.click('tr[data-p]');
  await p.waitForTimeout(1500);
  await foto(p, '55-risk-kartu');
  await tutupLembar(p);
  await buka(p, 'risiko');
  await foto(p, '50-risk-risiko');
  await p.evaluate(() => [...document.querySelectorAll('h3')].find(h => /telat bayar/.test(h.innerText))?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(400);
  await foto(p, '56-risk-telat');
  /* Unggah: berkas contoh dengan satu nama yang sengaja tidak dikenal, hanya sampai pratinjau. */
  const nama = await p.evaluate(() => [...document.querySelectorAll('tr.klik[data-p] b')].slice(-3).map(b => [b.innerText,
    b.parentElement.querySelector('.sub')?.innerText.split('·').pop().trim().replace(/^Kab\. /, '')]));
  const { writeFileSync: tulis } = await import('node:fs');
  const berkasTelat = join(process.cwd(), 'tmp', 'telat-bayar-contoh.csv');
  tulis(berkasTelat, '﻿' + ['nama_usaha;kabupaten_kota;hari_telat;sisa_pinjaman',
    ...nama.map(([n, k], i) => `${n};${k};${[0, 12, 45][i]};${[25, 8, 60][i]}000000`), 'Toko Tidak Dikenal;Karawang;5;3000000'].join('\r\n'));
  await p.evaluate(() => { const d = [...document.querySelectorAll('details.lk-rinci')].find(x => /telat bayar/.test(x.innerText)); if (d) d.open = true; });
  await p.setInputFiles('#tbBerkasTelat', berkasTelat);
  await p.waitForSelector('#tbSimpanTelat', { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => document.querySelector('#tbPeriode')?.scrollIntoView({ block: 'center' }));
  await p.waitForTimeout(400);
  await foto(p, '57-risk-unggah-telat');
  await p.evaluate(() => document.querySelector('.grid-indikator')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(400);
  await foto(p, '50b-risk-indikator');
  await buka(p, 'jejak');
  await foto(p, '51-risk-jejak');
  await p.context().close();
}

/* Admin */
{
  const p = await sesi('ADMIN', LAPTOP);
  await buka(p, 'pengaturan');
  await foto(p, '60-admin-pengaturan');
  await p.evaluate(() => { const d = document.querySelector('details.lk-rinci'); if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } });
  await p.waitForTimeout(400);
  await foto(p, '61-admin-pengaturan-bawah');
  await buka(p, 'jejak');
  await foto(p, '62-admin-jejak');
  await p.context().close();
}

/* Perwakilan anchor */
{
  const p = await sesi('PRINCIPAL', LAPTOP);
  await foto(p, '70-anchor-ringkasan');
  await buka(p, 'peta', 6000);
  await foto(p, '71-anchor-peta');
  await buka(p, 'pipeline');
  await foto(p, '72-anchor-prioritas');
  await buka(p, 'validasi');
  await foto(p, '73-anchor-pencocokan');
  await buka(p, 'peta', 6000);
  await p.evaluate(() => document.querySelector('details.lk-rinci')?.setAttribute('open', ''));
  await p.evaluate(() => { const el = document.querySelector('[data-p]'); el && el.click(); });
  await p.waitForTimeout(1500);
  await foto(p, '74-anchor-kartu');
  await p.context().close();
}

/* Tambah data: diambil paling akhir karena menambah isi basis data. */
{
  const p = await sesi('RM_CB', LAPTOP);
  await buka(p, 'tambah');
  await foto(p, '48-rmcb-tambah');
  /* Berkas contoh gaya Excel Indonesia: titik koma dan koma desimal. Dua baris sengaja salah
     supaya pratinjau memperlihatkan "perlu diperbaiki". */
  const { writeFileSync } = await import('node:fs');
  const csv = '﻿' + [
    'jenis;nama_usaha;ambil_dari;alamat;desa;kecamatan;kabupaten_kota;provinsi;belanja_per_bulan;kali_belanja_per_bulan;tahun_berdiri',
    'Distributor;PT Agro Cilamaya Lestari;;Jl. Raya Cilamaya 10;Cilamaya;Cilamaya Wetan;Karawang;Jawa Barat;1.250;4;2009',
    'Kios;Kios Berkah Tani;PT Agro Cilamaya Lestari;Jl. Pasar 2;Sukamulya;Cilamaya Kulon;Karawang;Jawa Barat;8,5;6;2016',
    'Kios;Kios Maju Jaya;PT Agro Cilamaya Lestari;Jl. Pasar 9;Mekarmaya;Cilamaya Wetan;Karawang;Jawa Barat;5;5;2018',
    'Petani;Poktan Sri Rejeki;Kios Berkah Tani;Dusun Krajan;Sukamulya;Cilamaya Kulon;Karawang;Jawa Barat;0,4;2;2020',
    'Petani;Poktan Mekar Sari;Kios Sumber Tani;Dusun Babakan;Sukamulya;Cilamaya Kulon;Karawang;Jawa Barat;0,3;2;2021',
    'Petani;Poktan Harapan;Kios Maju Jaya;Dusun Kaler;;;Karawangg;Jawa Barat;;;',
  ].join('\r\n');
  const berkas = join(process.cwd(), 'tmp', 'daftar-anchor-contoh.csv');
  writeFileSync(berkas, csv);
  await p.setInputFiles('#tbBerkas', berkas);
  await p.waitForSelector('.tb-pratinjau');
  await p.waitForTimeout(500);
  await p.evaluate(() => document.querySelector('.tb-pratinjau')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(300);
  await foto(p, '48b-rmcb-pratinjau');
  await p.evaluate(() => { const d = document.querySelector('#tbBaru'); d.open = true; d.scrollIntoView({ block: 'start' }); });
  await p.waitForTimeout(300);
  await foto(p, '48c-rmcb-rantai-baru');
  await p.context().close();
}
{
  const p = await sesi('ADMIN', LAPTOP);
  await buka(p, 'tambah');
  await p.fill('#ptNama', 'Siti Rahma');
  await p.selectOption('#ptUnit', 'Unit Cilamaya');
  await p.click('#ptSimpan');
  await p.waitForSelector('#ptHasil .info');
  await p.evaluate(() => { const el = document.querySelector('#tbAdmin'); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 70); });
  await p.waitForTimeout(400);
  await foto(p, '63-admin-unit-petugas');
  await p.waitForSelector('#wkCari', { timeout: 8000 }).catch(() => {});
  await p.fill('#wkCari', 'Cilamaya');
  await p.waitForTimeout(400);
  await p.evaluate(() => { const el = document.querySelector('#tbWilayah'); window.scrollTo(0, el.getBoundingClientRect().top + scrollY - 70); });
  await p.waitForTimeout(400);
  await foto(p, '64-admin-wilayah');
  await p.context().close();
}

await peramban.close();
console.log(`\nTersimpan di ${KELUAR}`);
