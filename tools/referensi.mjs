/* Tangkapan layar aplikasi luar sebagai referensi desain.
     node tools/referensi.mjs [folder-keluaran]
   Bawaan keluar ke ../06_naskah/grafik/referensi. Hanya membuka halaman publik, tidak masuk akun. */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const KELUAR = resolve(process.argv[2] || join(process.cwd(), '..', '06_naskah', 'grafik', 'referensi'));
mkdirSync(KELUAR, { recursive: true });

const DAFTAR = [
  { berkas: 'ref1_attio_crm', url: 'https://attio.com', gulir: 700, tunggu: 3500 },
  { berkas: 'ref2_linear', url: 'https://linear.app', gulir: 600, tunggu: 4000 },
  { berkas: 'ref3_mercury_bank', url: 'https://mercury.com', gulir: 500, tunggu: 3500 },
  { berkas: 'ref4_mercury_masuk', url: 'https://mercury.com/login', gulir: 0, tunggu: 3500 },
  { berkas: 'ref5_stripe_masuk', url: 'https://dashboard.stripe.com/login', gulir: 0, tunggu: 3500 },
  { berkas: 'ref6_linear_masuk', url: 'https://linear.app/login', gulir: 0, tunggu: 3000 },
];

/* Tolak cookie non-esensial bila tombolnya ada; kalau tidak ketemu, lanjut saja. */
const TOLAK = ['Reject', 'Reject all', 'Decline', 'Only necessary', 'Necessary only', 'Tolak'];

const peramban = await chromium.launch();
const konteks = await peramban.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
const page = await konteks.newPage();

for (const d of DAFTAR) {
  try {
    await page.goto(d.url, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForTimeout(d.tunggu);
    for (const t of TOLAK) {
      const b = page.getByRole('button', { name: t, exact: false }).first();
      if (await b.count().catch(() => 0)) { await b.click({ timeout: 1500 }).catch(() => {}); break; }
    }
    if (d.gulir) { await page.mouse.wheel(0, d.gulir); await page.waitForTimeout(1200); }
    await page.screenshot({ path: join(KELUAR, d.berkas + '.png') });
    console.log(`  ${d.berkas}.png  ${d.url}`);
  } catch (e) {
    console.log(`  GAGAL ${d.berkas}: ${e.message.split('\n')[0]}`);
  }
}

await peramban.close();
console.log(`\nTersimpan di ${KELUAR}`);
