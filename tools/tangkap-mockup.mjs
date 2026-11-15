/* Tangkapan layar mockup gaya Attio di 06_naskah/mockup.
     node tools/tangkap-mockup.mjs */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MOCKUP = resolve(join(process.cwd(), '..', '06_naskah', 'mockup'));
const KELUAR = resolve(join(process.cwd(), '..', '06_naskah', 'grafik'));
mkdirSync(KELUAR, { recursive: true });

const DAFTAR = [
  { berkas: 'mockup1_masuk', html: '1-masuk.html', penuh: false },
  { berkas: 'mockup2_prioritas', html: '2-prioritas.html', penuh: true },
  { berkas: 'mockup3_kartu', html: '3-kartu.html', penuh: true },
];

const peramban = await chromium.launch();
const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await konteks.newPage();

for (const d of DAFTAR) {
  await page.goto(pathToFileURL(join(MOCKUP, d.html)).href, { waitUntil: 'networkidle' });
  await page.waitForTimeout(700);
  await page.screenshot({ path: join(KELUAR, d.berkas + '.png') });
  console.log(`  ${d.berkas}.png`);
  if (d.penuh) {
    await page.screenshot({ path: join(KELUAR, d.berkas + '_penuh.png'), fullPage: true });
    console.log(`  ${d.berkas}_penuh.png`);
  }
}

await peramban.close();
console.log(`\nTersimpan di ${KELUAR}`);
