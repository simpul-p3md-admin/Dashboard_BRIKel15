/* Tangkapan layar tiap layar untuk laporan dan deck.
     node tools/tangkap.mjs [alamat] [folder-keluaran]
   Bawaan: alamat tayang, keluar ke ../06_naskah/grafik.
   Tiap layar diambil dengan peran yang memang memakainya sehari-hari. */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ALAMAT = process.argv[2] || 'https://dashboard-pipeline.muhammadrafi0028.workers.dev';
const KELUAR = resolve(process.argv[3] || join(process.cwd(), '..', '06_naskah', 'grafik'));
mkdirSync(KELUAR, { recursive: true });

const PIN = { PRINCIPAL: '417203', RM_CB: '528614', RO: '630925', KEPALA_UNIT: '741836', MANTRI: '852947', RISK: '963158', ADMIN: '174269' };

/* nama berkas, layar, peran, dan apakah seluruh halaman ikut diambil */
/* tunggu: jeda tambahan untuk layar berpeta, supaya ubin citra satelit sempat termuat. */
const DAFTAR = [
  { berkas: 'app9_direksi', layar: 'direksi', peran: 'RM_CB', penuh: true, tunggu: 7000 },
  { berkas: 'app7_rantai', layar: 'rantai', peran: 'RM_CB', penuh: true },
  { berkas: 'app8_lintas', layar: 'lintas', peran: 'RM_CB' },
  { berkas: 'app0_ringkasan', layar: 'ringkasan', peran: 'RM_CB' },
  { berkas: 'app1_peta', layar: 'peta', peran: 'RM_CB', penuh: true, tunggu: 6000 },
  { berkas: 'app3_validasi', layar: 'validasi', peran: 'RM_CB' },
  /* Sejak audit 16 Nov 2026 Prioritas adalah layar kantor wilayah; unit kerja memakai Kunjungan. */
  { berkas: 'app2_pipeline', layar: 'pipeline', peran: 'RO', penuh: true },
  { berkas: 'app5_risiko', layar: 'risiko', peran: 'RISK', penuh: true },
  { berkas: 'app6_pengaturan', layar: 'pengaturan', peran: 'ADMIN' },
];

const LEBAR = 1280, TINGGI = 900;

async function masuk(page, peran) {
  await page.goto(ALAMAT, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.removeItem('dpp_token'));
  await page.goto(ALAMAT, { waitUntil: 'networkidle' });
  await page.fill('#pin', PIN[peran]);
  await page.click('#btnMasuk');
  await page.waitForSelector('#app:not(.hidden)', { timeout: 15000 });
  await page.waitForSelector('#isi h1.hal', { timeout: 15000 });
}

async function bukaLayar(page, layar, tunggu = 600) {
  await page.evaluate((l) => window.buka(l), layar);
  await page.waitForSelector('#isi h1.hal', { timeout: 15000 });
  await page.waitForTimeout(tunggu);
}

const peramban = await chromium.launch();
const konteks = await peramban.newContext({ viewport: { width: LEBAR, height: TINGGI }, deviceScaleFactor: 2 });
const page = await konteks.newPage();

let peranKini = null;
for (const d of DAFTAR) {
  if (d.peran !== peranKini) { await masuk(page, d.peran); peranKini = d.peran; }
  /* Peta Ekosistem diambil untuk rantai Pupuk Kujang supaya sama dengan cerita di deck. */
  if (d.layar === 'peta') await page.evaluate(async () => {
    /* global api, S, tulisKepalaRantai */
    await api('pilihRantai', 'R-PUPUK'); S.saya = await api('saya'); tulisKepalaRantai();
  });
  await bukaLayar(page, d.layar, d.tunggu);
  await page.screenshot({ path: join(KELUAR, d.berkas + '.png') });
  console.log(`  ${d.berkas}.png  (${d.peran})`);
  if (d.penuh) {
    await page.screenshot({ path: join(KELUAR, d.berkas + '_penuh.png'), fullPage: true });
    console.log(`  ${d.berkas}_penuh.png`);
  }
}

/* Tampilan HP untuk Mantri — layar yang dipakai setiap hari di lapangan */
const hp = await peramban.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true,
  userAgent: 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36',
});
const pageHp = await hp.newPage();
await masuk(pageHp, 'MANTRI');
await bukaLayar(pageHp, 'kunjungan');
await pageHp.screenshot({ path: join(KELUAR, 'app10hp_kunjungan_mantri.png') });
console.log('  app10hp_kunjungan_mantri.png  (MANTRI, tampilan HP)');
await pageHp.evaluate(() => document.querySelector('.kj')?.click());
await pageHp.waitForTimeout(1200);
await pageHp.screenshot({ path: join(KELUAR, 'app11hp_hasil_kunjungan.png') });
console.log('  app11hp_hasil_kunjungan.png  (MANTRI, lembar isi hasil)');
await masuk(pageHp, 'KEPALA_UNIT');
await bukaLayar(pageHp, 'rekap');
await pageHp.screenshot({ path: join(KELUAR, 'app12hp_rekap_kaunit.png') });
console.log('  app12hp_rekap_kaunit.png  (KEPALA_UNIT, tampilan HP)');

await peramban.close();
console.log(`\nTersimpan di ${KELUAR}`);
