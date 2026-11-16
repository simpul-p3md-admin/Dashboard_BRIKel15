/* Adapter basis data untuk pengembangan lokal (node:sqlite).
   Bentuk antarmukanya sama dengan src/db-d1.mjs, jadi src/api.mjs tidak tahu bedanya. */
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const AKAR = fileURLToPath(new URL('..', import.meta.url));

export function dbLokal(berkas) {
  const baru = !existsSync(berkas);
  mkdirSync(dirname(berkas), { recursive: true });
  const db = new DatabaseSync(berkas);
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(readFileSync(join(AKAR, 'schema.sql'), 'utf8'));
  if (baru || !db.prepare('SELECT COUNT(*) n FROM pelaku').get().n)
    db.exec(readFileSync(join(AKAR, 'seed.sql'), 'utf8'));

  const siap = new Map();
  const pre = (sql) => { let s = siap.get(sql); if (!s) { s = db.prepare(sql); siap.set(sql, s); } return s; };
  return {
    async all(sql, ...p) { return pre(sql).all(...p); },
    async get(sql, ...p) { return pre(sql).get(...p) ?? null; },
    async run(sql, ...p) { const r = pre(sql).run(...p); return { changes: Number(r.changes) }; },
    async batch(perintah) {
      if (!perintah.length) return;
      db.exec('BEGIN');
      try { for (const [sql, p] of perintah) pre(sql).run(...p); db.exec('COMMIT'); }
      catch (e) { db.exec('ROLLBACK'); throw e; }
    },
    mentah: db,
  };
}
