/* Tangkapan layar mockup gaya Attio + menu navy di 06_naskah/mockup.
     node tools/tangkap-mockup.mjs */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MOCKUP = resolve(join(process.cwd(), '..', '06_naskah', 'mockup'));
const KELUAR = resolve(join(process.cwd(), '..', '06_naskah', 'grafik'));
mkdirSync(KELUAR, { recursive: true });

/* sisi: dipaksa ke class tertentu. null = biarkan seperti di berkasnya. */
const DAFTAR = [
  { berkas: 'ui1_masuk', html: '5-masuk-foto.html', sisi: null },
  { berkas: 'ui2_ringkasan', html: '6-ringkasan.html', sisi: null, penuh: true },
  { berkas: 'ui3_peta', html: '10-peta.html', sisi: null, penuh: true },
  { berkas: 'ui4_prioritas', html: '2-prioritas.html', sisi: 'sisi-navy', penuh: true },
  { berkas: 'ui5_kartu', html: '3-kartu.html', sisi: 'sisi-navy', penuh: true },
  { berkas: 'ui6_validasi', html: '7-validasi.html', sisi: null, penuh: true },
  { berkas: 'ui7_kebocoran', html: '8-kebocoran.html', sisi: null, penuh: true },
  { berkas: 'ui8_risiko', html: '9-risiko.html', sisi: null, penuh: true },
  /* perbandingan warna menu, dipakai saat memilih palet */
  { berkas: 'sisi1_putih', html: '2-prioritas.html', sisi: '' },
  { berkas: 'sisi2_abu', html: '2-prioritas.html', sisi: 'sisi-abu' },
  { berkas: 'sisi3_navy', html: '2-prioritas.html', sisi: 'sisi-navy' },
];

const peramban = await chromium.launch();
const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await konteks.newPage();

for (const d of DAFTAR) {
  await page.goto(pathToFileURL(join(MOCKUP, d.html)).href, { waitUntil: 'networkidle' });
  if (d.sisi !== null && d.sisi !== undefined) await page.evaluate((c) => { document.body.className = c; }, d.sisi);
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(KELUAR, d.berkas + '.png') });
  console.log(`  ${d.berkas}.png`);
  if (d.penuh) {
    await page.screenshot({ path: join(KELUAR, d.berkas + '_penuh.png'), fullPage: true });
  }
}

await peramban.close();
console.log(`\nTersimpan di ${KELUAR}`);
