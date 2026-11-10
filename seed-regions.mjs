#!/usr/bin/env node
// Menyalin data wilayah dari wilayah.id (provinsi, kabupaten/kota, kecamatan) menjadi SQL untuk tabel `regions` (Turso/libSQL).
//
// Pakai (Node 22+):
//   pnpm seed:regions                                 -> menulis seed/regions.sql
//   turso db shell <NAMA_DB> < seed/regions.sql
//
// Jalankan sekali saat setup, dan ulangi hanya bila ada keputusan Kemendagri baru.
// Data tidak dipanggil dari wilayah.id pada setiap permintaan pengguna.
//
// normalizeName() berasal dari packages/shared agar pencocokan konsisten di semua aplikasi.

import { mkdir, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { normalizeName } from './packages/shared/dist/index.js';

export { normalizeName };

const BASE = 'https://wilayah.id/api';
const CONCURRENCY = 4;
const CHUNK = 100; // baris per INSERT, supaya tiap statement tetap kecil

function regencyKind(name) {
  const n = String(name).toLowerCase();
  if (n.startsWith('kota')) return 'kota';
  if (n.startsWith('kabupaten')) return 'kabupaten';
  return null;
}

const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`);

/** Susun SQL dari data yang sudah diambil. Urutan: provinsi -> kabupaten/kota -> kecamatan (foreign key). */
export function buildSql({ provinces, regencies, districts }) {
  const rows = [
    ...provinces.map((r) => [r.code, 1, null, r.name, normalizeName(r.name), null]),
    ...regencies.map((r) => [r.code, 2, r.parent, r.name, normalizeName(r.name), regencyKind(r.name)]),
    ...districts.map((r) => [r.code, 3, r.parent, r.name, normalizeName(r.name), null]),
  ];
  const out = ['-- Dibuat oleh scripts/seed-regions.mjs dari wilayah.id (aman dijalankan ulang: upsert, tidak menghapus baris)'];
  for (let i = 0; i < rows.length; i += CHUNK) {
    const values = rows
      .slice(i, i + CHUNK)
      .map((r) => `(${q(r[0])},${r[1]},${q(r[2])},${q(r[3])},${q(r[4])},${q(r[5])})`)
      .join(',\n  ');
    out.push(
      `INSERT INTO regions (code, level, parent_code, name, name_norm, kind) VALUES\n  ${values}\n` +
        'ON CONFLICT(code) DO UPDATE SET level=excluded.level, parent_code=excluded.parent_code, name=excluded.name, name_norm=excluded.name_norm, kind=excluded.kind;',
    );
  }
  return out.join('\n') + '\n';
}

async function getJson(path, tries = 3) {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(`${BASE}/${path}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json = await res.json();
      return json.data ?? [];
    } catch (err) {
      if (attempt >= tries) throw new Error(`Gagal mengambil ${path}: ${err.message}`);
      await new Promise((r) => setTimeout(r, 500 * attempt));
    }
  }
}

/** Jalankan fn untuk setiap item dengan batas konkurensi. */
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        results[i] = await fn(items[i], i);
      }
    }),
  );
  return results;
}

async function main() {
  console.log('Mengambil provinsi...');
  const provinces = await getJson('provinces.json');

  console.log(`Mengambil kabupaten/kota untuk ${provinces.length} provinsi...`);
  const regencyLists = await mapLimit(provinces, CONCURRENCY, async (p) =>
    (await getJson(`regencies/${p.code}.json`)).map((r) => ({ ...r, parent: p.code })),
  );
  const regencies = regencyLists.flat();

  console.log(`Mengambil kecamatan untuk ${regencies.length} kabupaten/kota (butuh beberapa menit)...`);
  let done = 0;
  const districtLists = await mapLimit(regencies, CONCURRENCY, async (r) => {
    const list = (await getJson(`districts/${r.code}.json`)).map((d) => ({ ...d, parent: r.code }));
    if (++done % 50 === 0) console.log(`  ${done}/${regencies.length}`);
    return list;
  });
  const districts = districtLists.flat();

  await mkdir('seed', { recursive: true });
  await writeFile('seed/regions.sql', buildSql({ provinces, regencies, districts }));
  console.log(`Selesai: ${provinces.length} provinsi, ${regencies.length} kabupaten/kota, ${districts.length} kecamatan -> seed/regions.sql`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
