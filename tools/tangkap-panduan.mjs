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

const PIN = { PRINCIPAL: '417203', RM_CB: '528614', RO: '630925', KEPALA_UNIT: '741836', MANTRI: '852947', RISK: '963158', ADMIN: '174269' };
const HP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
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
  /* simpan dengan alasan, lalu buka lagi dari tab Sudah untuk memperlihatkan foto tersimpan */
  const namaUsaha = await p.evaluate(() => document.querySelector('#modalWadah .sheet-head b')?.innerText);
  await p.click('.hk [data-a]');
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
  await p.evaluate(() => document.querySelector('.dx-grid3')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(500);
  await foto(p, '30b-ro-semua-rantai-bawah');
  await buka(p, 'pipeline');
  await foto(p, '31a-ro-prioritas-atas');
  await p.click('.tabel-kantor tr.klik');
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
  await p.context().close();
}

/* RM Corporate Banking */
{
  const p = await sesi('RM_CB', LAPTOP);
  await p.waitForTimeout(7000);
  await foto(p, '40-rmcb-direksi');
  await foto(p, '40a-kepala-halaman', { clip: { x: 0, y: 0, width: 1366, height: 120 } });
  await p.evaluate(() => document.querySelector('.dx-grid3')?.scrollIntoView({ block: 'start' }));
  await p.waitForTimeout(500);
  await foto(p, '40b-rmcb-direksi-bawah');
  await p.evaluate(() => window.scrollTo(0, 0));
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
  await p.click('.tabel-kantor tr.klik');
  await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelector('tr.isi-kantor [data-p]')?.click());
  await p.waitForTimeout(1500);
  await foto(p, '46-rmcb-kartu');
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

await peramban.close();
console.log(`\nTersimpan di ${KELUAR}`);
