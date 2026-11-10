/* Adapter basis data untuk Cloudflare D1. Bentuk antarmukanya sama dengan src/db-lokal.mjs. */
export function dbD1(DB) {
  const siap = (sql, p) => p.length ? DB.prepare(sql).bind(...p) : DB.prepare(sql);
  return {
    async all(sql, ...p) { return (await siap(sql, p).all()).results || []; },
    async get(sql, ...p) { return (await siap(sql, p).first()) ?? null; },
    async run(sql, ...p) { const r = await siap(sql, p).run(); return { changes: r.meta?.changes ?? 0 }; },
  };
}
