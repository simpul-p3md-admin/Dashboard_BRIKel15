/* Menggambar diagram alur aplikasi dari 06_naskah/grafik/alur_aplikasi.html ke PNG.
     node tools/gambar-alur.mjs */
import { chromium } from 'playwright';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const GRAFIK = resolve(process.cwd(), '..', '06_naskah', 'grafik');
const peramban = await chromium.launch();
const halaman = await peramban.newPage({ viewport: { width: 1600, height: 980 }, deviceScaleFactor: 2 });
await halaman.goto(pathToFileURL(join(GRAFIK, 'alur_aplikasi.html')).href);
await halaman.locator('#alur').screenshot({ path: join(GRAFIK, 'alur_aplikasi.png') });
await peramban.close();
console.log('Tersimpan: ' + join(GRAFIK, 'alur_aplikasi.png'));
