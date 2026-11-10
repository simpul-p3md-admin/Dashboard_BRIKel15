/* Layar A · Peta Ekosistem — titik pelaku, pohon rantai, jumlah per lapisan, kartu pelaku. */
'use strict';

const WARNA_LAPISAN = { L0: '#14254d', L1: '#22408a', L2: '#2c50a8', L3: '#c9a227' };

function gPeta(titik, bisaKlik) {
  if (!titik.length) return `<div class="gfk"><div class="empty">Belum ada pelaku berkoordinat dalam lingkup Anda.</div></div>`;
  const w = 640, h = 380, tepi = 26;
  const lat = titik.map(t => t.lat), lng = titik.map(t => t.lng);
  const [a, b] = [Math.min(...lat), Math.max(...lat)], [c, d] = [Math.min(...lng), Math.max(...lng)];
  const sx = (v) => tepi + ((v - c) / ((d - c) || 1)) * (w - tepi * 2);
  const sy = (v) => h - tepi - ((v - a) / ((b - a) || 1)) * (h - tepi * 2);
  const jaring = Array.from({ length: 5 }, (_, i) => {
    const y = tepi + i * (h - tepi * 2) / 4, x = tepi + i * (w - tepi * 2) / 4;
    return `<line x1="${tepi}" x2="${w - tepi}" y1="${y}" y2="${y}" stroke="#eef1f6"/><line y1="${tepi}" y2="${h - tepi}" x1="${x}" x2="${x}" stroke="#eef1f6"/>`;
  }).join('');
  const titikSvg = titik.map((t, i) => {
    const r = t.lapisan === 'L0' ? 9 : t.lapisan === 'L1' ? 7 : t.lapisan === 'L2' ? 5.5 : 4;
    return `<circle cx="${sx(t.lng).toFixed(1)}" cy="${sy(t.lat).toFixed(1)}" r="${r}" fill="${WARNA_LAPISAN[t.lapisan]}"
      fill-opacity=".85" stroke="#fff" stroke-width="1.2" ${bisaKlik ? `data-p="${E(t.id)}" style="cursor:pointer"` : ''}>
      <title>${E(t.nama || t.lapisan)} · ${E(t.wilayah)}</title></circle>`;
  }).join('');
  const legenda = Object.entries(WARNA_LAPISAN).map(([l, warna]) =>
    `<span><i style="background:${warna};border-radius:50%"></i>${l} · ${titik.filter(t => t.lapisan === l).length}</span>`).join('');
  return `<div class="gfk" id="petaWadah">${BADGE_CONTOH}<div class="jd">Sebaran pelaku${bisaKlik ? ' — klik titik untuk membuka kartu pelaku' : ' (agregat, tanpa identitas)'}</div>
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Sebaran pelaku">
      <rect x="${tepi}" y="${tepi}" width="${w - tepi * 2}" height="${h - tepi * 2}" fill="#fafbfd" stroke="#e5e7eb" rx="8"/>
      ${jaring}${titikSvg}
      <text x="${tepi + 6}" y="${h - tepi - 8}" font-size="10" fill="#9ca3af">koordinat relatif — bukan peta berskala</text>
    </svg><div class="legenda">${legenda}</div></div>`;
}

function gPohon(pohon) {
  const anak = (induk) => pohon.filter(p => p.induk === induk);
  const simpul = (p, dalam) => {
    const ank = anak(p.id);
    const kepala = `<div class="nd" data-p="${E(p.id)}"><span class="kd ${p.lapisan}">${p.lapisan}</span>
      <span class="nm">${E(p.nama)}</span>${ank.length ? `<span class="bdg n">${ank.length}</span>` : ''}</div>`;
    if (!ank.length) return kepala;
    if (dalam >= 2) return `<details><summary style="font-size:13px;list-style:none">${kepala}</summary>
      <div class="ank">${ank.map(x => simpul(x, dalam + 1)).join('')}</div></details>`;
    return kepala + `<div class="ank">${ank.map(x => simpul(x, dalam + 1)).join('')}</div>`;
  };
  const akar = pohon.filter(p => !p.induk || !pohon.some(x => x.id === p.induk));
  return `<div class="gfk pohon">${BADGE_CONTOH}<div class="jd">Struktur rantai</div>${akar.map(p => simpul(p, 0)).join('')}</div>`;
}

async function layar_peta() {
  const d = await api('peta');
  const agregat = d.tingkat !== 'penuh';
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal"><span class="kd">A ·</span> Peta Ekosistem</h1>
    <p class="ket">Siapa ada di lapisan mana, di bawah siapa, dan sedekat apa dengan unit BRI.
      ${agregat ? 'Peran Anda melihat modul ini pada tingkat <b>agregat</b>: tanpa identitas pelaku.' : ''}</p>
    ${pita(d.pita)}
    ${gridMetrik(d.metrik)}
    ${CATATAN_AMBANG}
    ${gPeta(d.titik, !agregat)}
    ${gBatang('Jumlah pelaku per lapisan', d.perLapisan.map(l => ({ label: l.lapisan, jumlah: l.jumlah })))}
    ${d.pohon ? gPohon(d.pohon) : ''}
    <h3>Sebaran wilayah</h3>
    <div class="tbl"><table><thead><tr><th>Kabupaten / kota</th><th class="r">Pelaku</th></tr></thead>
      <tbody>${d.perWilayah.map(w => `<tr><td>${E(w.wilayah)}</td><td class="r">${angka(w.jumlah)}</td></tr>`).join('')}</tbody></table></div>
    ${tunggu('Status nasabah BRI per pelaku', 'field status_nasabah_bri bersumber dari sistem bank dan belum ada izin aksesnya')}
  </section>`;

  for (const el of document.querySelectorAll('[data-p]')) el.onclick = () => kartuPelaku(el.dataset.p);
}

async function kartuPelaku(id) {
  const { isi } = sheet('Kartu pelaku', '<div class="empty">Memuat…</div>');
  try {
    const d = await api('pelaku', id);
    const p = d.pelaku;
    const r = d.rujukan;
    isi.innerHTML = `
      <div class="card">${BADGE_CONTOH}
        <div style="font-size:17px;font-weight:700;color:#111827">${E(p.nama_badan_usaha)}</div>
        <div class="small" style="margin-bottom:8px"><span class="bdg">${E(p.lapisan)}</span> ${E(p.kabupaten_kota)}</div>
        <div class="kv"><span class="k">Alamat</span><span class="v">${E(p.alamat)}</span></div>
        <div class="kv"><span class="k">NIB / NPWP</span><span class="v">${E(p.nib_atau_npwp || '—')}</span></div>
        <div class="kv"><span class="k">Unit BRI terdekat</span><span class="v">${E(p.unit_bri_terdekat)}</span></div>
        <div class="kv"><span class="k">Induk</span><span class="v">${d.induk ? E(d.induk.nama_badan_usaha) : '— (puncak rantai)'}</span></div>
        <div class="kv"><span class="k">Pelaku di bawahnya</span><span class="v">${d.anak.length}</span></div>
        <div class="kv"><span class="k">Dasar pemrosesan</span><span class="v">${E(p.dasar_pemrosesan.replace(/_/g, ' '))}</span></div>
        <div class="kv"><span class="k">Data diperbarui</span><span class="v">${E(tanggalID(p.tanggal_pembaruan_data))} · ${p.umur_data} hari lalu</span></div>
      </div>
      ${r ? `<h3>Pipeline</h3><div class="card">${BADGE_CONTOH}
        <div class="kv"><span class="k">Tahap</span><span class="v"><b>${E(r.status_pipeline.replace(/_/g, ' '))}</b></span></div>
        <div class="kv"><span class="k">Dirujuk</span><span class="v">${E(tanggalID(r.tanggal_dirujuk))} · ${r.hari_sejak_rujukan} hari lalu</span></div>
        <div class="kv"><span class="k">Mantri</span><span class="v">${E(r.nama_mantri_penanggung_jawab || '—')}</span></div></div>`
      : '<h3>Pipeline</h3><div class="info plain">Pelaku ini belum masuk daftar rujukan.</div>'}
      ${d.validasi ? `<h3>Validasi</h3><div class="card">${BADGE_CONTOH}
        <div class="kv"><span class="k">Klaim</span><span class="v">${E(d.validasi.klaim_pelaku)}</span></div>
        <div class="kv"><span class="k">Skor kemiripan</span><span class="v">${d.validasi.skor_kemiripan_nama}</span></div></div>` : ''}
      ${d.sinyal.length ? `<h3>Sinyal risiko</h3>${d.sinyal.map(s => `<div class="card" style="padding:10px 12px">${BADGE_CONTOH}
        <b>${E(s.jenis.replace(/_/g, ' '))}</b> <span class="bdg n">${E(s.sumber)}</span>
        <div class="small">${E(s.keterangan || '')} · sejak ${E(tanggalID(s.aktif_sejak))}</div></div>`).join('')}` : ''}
      ${tunggu('Status nasabah dan nilai simpanan', 'bersumber dari sistem bank')}
      <p class="sumber">Pembukaan kartu ini dicatat di <code>jejak_akses</code>.</p>`;
  } catch (e) { isi.innerHTML = `<div class="info warn">${E(e.message)}</div>`; }
}
