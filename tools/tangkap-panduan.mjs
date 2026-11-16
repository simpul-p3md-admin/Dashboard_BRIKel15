/* Tangkapan layar untuk panduan per peran (06_naskah/panduan_peran.md).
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
const LAPTOP = { viewport: { width: 1366, height: 800 }, deviceScaleFactor: 1.5 };

const peramban = await chromium.launch();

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
  /* "Cara membaca" terbuka saat kunjungan pertama; dilipat supaya isi layar terlihat. */
  await p.evaluate(() => { for (const d of document.querySelectorAll('details.cara')) d.open = false; });
  await p.waitForTimeout(800);
  return p;
}
async function buka(p, layar, tunggu = 900) {
  await p.evaluate(l => window.buka(l), layar);
  await p.waitForSelector('#isi h1.hal');
  await p.evaluate(() => { for (const d of document.querySelectorAll('details.cara')) d.open = false; });
  await p.waitForTimeout(tunggu);
}
async function foto(p, nama) {
  await p.screenshot({ path: join(KELUAR, nama + '.png') });
  console.log('  ' + nama + '.png');
}

/* Masuk */
{
  const p = await sesi('MASUK', LAPTOP);
  await foto(p, '00-masuk');
  await p.context().close();
}

/* Mantri */
{
  const p = await sesi('MANTRI', HP);
  await foto(p, '10-mantri-kunjungan');
  await p.evaluate(() => { const d = document.querySelector('details.cara'); if (d) d.open = true; });
  await p.waitForTimeout(300);
  await foto(p, '11-mantri-cara-membaca');
  await p.evaluate(() => { for (const d of document.querySelectorAll('details.cara')) d.open = false; });
  await p.click('.kj');
  await p.waitForSelector('.hk');
  await p.waitForTimeout(500);
  await foto(p, '12-mantri-lembar');
  await p.click('.hk [data-s="1"]');
  await p.click('.hk [data-h="tidak_cocok"]');
  await p.waitForTimeout(300);
  await foto(p, '13-mantri-tidak-cocok');
  await p.evaluate(() => document.querySelector('#modalWadah .sheet-head button')?.click());
  await buka(p, 'peta', 6000);
  await foto(p, '14-mantri-peta');
  await p.evaluate(() => document.querySelector('#btnIstilah').click());
  await p.waitForTimeout(600);
  await foto(p, '15-istilah');
  await p.context().close();
}

/* Kepala Unit */
{
  const p = await sesi('KEPALA_UNIT', HP);
  await foto(p, '20-kaunit-kunjungan');
  await buka(p, 'rekap');
  await foto(p, '21-kaunit-rekap');
  await p.context().close();
}

/* Kantor wilayah */
{
  const p = await sesi('RO', LAPTOP);
  await p.waitForTimeout(7000);
  await foto(p, '30-ro-direksi');
  await buka(p, 'pipeline');
  await p.click('.tabel-kantor tr.klik');
  await p.waitForTimeout(800);
  await foto(p, '31-ro-prioritas');
  await p.context().close();
}

/* RM Corporate Banking */
{
  const p = await sesi('RM_CB', LAPTOP);
  await p.waitForTimeout(6000);
  const semen = await p.$('.pi-saring [data-sr="R-SEMEN"]');
  if (semen) { await semen.click(); await p.waitForTimeout(5000); }
  await p.evaluate(() => document.querySelector('.dx-peta')?.scrollIntoView());
  await p.waitForTimeout(800);
  await foto(p, '40-rmcb-peta-semen');
  await buka(p, 'rantai');
  await foto(p, '41-rmcb-pilih-rantai');
  await buka(p, 'peta', 6000);
  await foto(p, '42-rmcb-peta-rantai');
  await buka(p, 'validasi');
  await foto(p, '43-rmcb-pencocokan');
  await buka(p, 'pipeline');
  await p.click('.tabel-kantor tr.klik');
  await p.waitForTimeout(600);
  await p.evaluate(() => document.querySelector('tr.isi-kantor [data-p]')?.click());
  await p.waitForTimeout(1500);
  await foto(p, '44-rmcb-kartu');
  await p.context().close();
}

/* Pengelola risiko */
{
  const p = await sesi('RISK', LAPTOP);
  await buka(p, 'risiko');
  await foto(p, '50-risk-risiko');
  await buka(p, 'jejak');
  await foto(p, '51-risk-jejak');
  await p.context().close();
}

/* Admin */
{
  const p = await sesi('ADMIN', LAPTOP);
  await buka(p, 'pengaturan');
  await foto(p, '60-admin-pengaturan');
  await p.context().close();
}

/* Perwakilan anchor */
{
  const p = await sesi('PRINCIPAL', LAPTOP);
  await foto(p, '70-anchor-ringkasan');
  await buka(p, 'validasi');
  await foto(p, '71-anchor-pencocokan');
  await p.context().close();
}

await peramban.close();
console.log(`\nTersimpan di ${KELUAR}`);
