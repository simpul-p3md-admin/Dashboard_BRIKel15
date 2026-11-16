/* Cloudflare Worker. Berkas tampilan disajikan lewat Workers Assets (binding ASSETS),
   basis data lewat D1 (binding DB). Lihat wrangler.toml. */
import { dbD1 } from './db-d1.mjs';
import { buatApi, tanganiPermintaan } from './api.mjs';

const JSON_HEAD = { 'content-type': 'application/json; charset=utf-8' };

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api') {
      if (request.method !== 'POST')
        return new Response(JSON.stringify({ ok: false, error: 'Pakai POST' }), { status: 405, headers: JSON_HEAD });
      let badan;
      try { badan = await request.json(); }
      catch { return new Response(JSON.stringify({ ok: false, error: 'Badan permintaan bukan JSON' }), { status: 400, headers: JSON_HEAD }); }

      const lokal = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
      const app = buatApi(dbD1(env.DB));
      const ip = request.headers.get('CF-Connecting-IP') || 'tanpa-alamat';
      const { kode, jawab } = await tanganiPermintaan(app, badan, lokal, ip);
      return new Response(JSON.stringify(jawab), { status: kode, headers: JSON_HEAD });
    }

    return env.ASSETS.fetch(request);
  },
};
