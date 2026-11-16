/* Layar A · Peta Ekosistem — sebaran pelaku, bentuk rantai dari anchor sampai hilir, kartu pelaku.
   Sebutan tiap lapisan diambil dari rantai yang sedang dibuka, bukan dipaku ke istilah pupuk. */
'use strict';

const WARNA_LAPISAN = { L0: '#14254d', L1: '#22408a', L2: '#2c50a8', L3: '#c9a227' };
const kodeLapisan = (l) => (S.saya && S.saya.lapisan && S.saya.lapisan[l] ? S.saya.lapisan[l].kode : l);
const KODE_LAPISAN = new Proxy({}, { get: (_, l) => kodeLapisan(l) });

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
  const titikSvg = titik.map(t => {
    const r = t.lapisan === 'L0' ? 9 : t.lapisan === 'L1' ? 7 : t.lapisan === 'L2' ? 5 : 3.6;
    return `<circle cx="${sx(t.lng).toFixed(1)}" cy="${sy(t.lat).toFixed(1)}" r="${r}" fill="${WARNA_LAPISAN[t.lapisan]}"
      fill-opacity=".85" stroke="#fff" stroke-width="1.1" ${bisaKlik ? `data-p="${E(t.id)}" style="cursor:pointer"` : ''}>
      <title>${E(t.nama || KODE_LAPISAN[t.lapisan])} · ${E(t.wilayah)}${t.skor != null ? ' · skor ' + t.skor : ''}</title></circle>`;
  }).join('');
  const legenda = Object.entries(WARNA_LAPISAN).map(([l, warna]) =>
    `<span><i style="background:${warna};border-radius:50%"></i>${KODE_LAPISAN[l]} · ${titik.filter(t => t.lapisan === l).length}</span>`).join('');
  return `<div class="gfk">${BADGE_CONTOH}<div class="jd">Sebaran pelaku${bisaKlik ? ' — klik titik untuk membuka kartu pelaku' : ' (agregat, tanpa identitas)'}</div>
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
    const kepala = `<div class="nd" data-p="${E(p.id)}"><span class="kd ${p.lapisan}">${E(KODE_LAPISAN[p.lapisan])}</span>
      <span class="nm">${E(p.nama)}</span>${ank.length ? `<span class="bdg n">${ank.length}</span>` : ''}</div>`;
    if (!ank.length) return kepala;
    if (dalam >= 1) return `<details><summary style="font-size:13px;list-style:none">${kepala}</summary>
      <div class="ank">${ank.map(x => simpul(x, dalam + 1)).join('')}</div></details>`;
    return kepala + `<div class="ank">${ank.map(x => simpul(x, dalam + 1)).join('')}</div>`;
  };
  const akar = pohon.filter(p => !p.induk || !pohon.some(x => x.id === p.induk));
  return `<div class="gfk pohon">${BADGE_CONTOH}<div class="jd">Struktur rantai — klik ${E(kodeLapisan('L1'))} untuk membuka jaringannya</div>${akar.map(p => simpul(p, 0)).join('')}</div>`;
}

async function layar_peta() {
  const d = await api('peta');
  const agregat = d.tingkat !== 'penuh';
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Peta ${E(d.rantai.nama)}</h1>
    <p class="ket">Siapa ada di lapisan mana, di bawah siapa, dan ditangani kantor BRI yang mana.
      ${agregat ? 'Peran Anda melihat modul ini pada tingkat <b>agregat</b>: tanpa identitas pelaku.' : ''}</p>

    <div class="kepala"><p class="ins">${E(d.insight)}</p></div>

    <div id="petaRantai"><div class="empty">Memuat peta…</div></div>
    ${gridMetrik(d.metrik)}
    ${d.pohon ? gPohon(d.pohon) : ''}
    <h3>Sebaran wilayah</h3>
    <div class="tbl"><table><thead><tr><th>Kabupaten / kota</th><th class="r">Pelaku</th></tr></thead>
      <tbody>${d.perWilayah.map(w => `<tr><td>${E(w.wilayah)}</td><td class="r">${angka(w.jumlah)}</td></tr>`).join('')}</tbody></table></div>
    ${tunggu('Status nasabah BRI per pelaku', 'field status_nasabah_bri bersumber dari sistem bank dan belum ada izin aksesnya')}
  </section>`;

  for (const el of document.querySelectorAll('[data-p]')) el.onclick = (ev) => { ev.stopPropagation(); kartuPelaku(el.dataset.p); };

  /* Peta satelit, titik diwarnai menurut lapisan. Bila pustaka peta tidak bisa dimuat,
     sebaran titik versi sederhana tetap ditampilkan. */
  const lapisan = S.saya.lapisan || {};
  try {
    await PetaIndonesia.buat($('#petaRantai'), {
      titik: d.titik.map(t => ({ ...t, keterangan: (lapisan[t.lapisan] ? lapisan[t.lapisan].kode : '') + ' · ' })),
      tinggi: 440,
      warnaTitik: (t) => WARNA_LAPISAN_PETA[t.lapisan],
      legendaTitik: ['L1', 'L2', 'L3'].map(l => ({ warna: WARNA_LAPISAN_PETA[l], label: lapisan[l] ? lapisan[l].kode : l })),
      ringkasTitik: (isi) => `<div class="pi-per">${['L1', 'L2', 'L3'].map(l => {
        const n = isi.filter(t => t.lapisan === l).length;
        return n ? `<span><i style="background:${WARNA_LAPISAN_PETA[l]}"></i>${E(lapisan[l] ? lapisan[l].kode : l)} <b>${n}</b></span>` : '';
      }).join('')}</div>`,
      bukaPelaku: agregat ? null : (id) => kartuPelaku(id),
    });
  } catch (e) {
    $('#petaRantai').innerHTML = `<div class="info warn">Peta satelit tidak bisa dimuat (${E(e.message)}). Ditampilkan sebaran titiknya saja.</div>`
      + gPeta(d.titik, !agregat);
    for (const el of document.querySelectorAll('#petaRantai [data-p]')) el.onclick = (ev) => { ev.stopPropagation(); kartuPelaku(el.dataset.p); };
  }
}

/* Warna lapisan di atas citra satelit: anchor putih, lalu kuning, biru muda, merah muda. */
const WARNA_LAPISAN_PETA = { L0: '#ffffff', L1: '#f2c14e', L2: '#4cc9f0', L3: '#ff8fab' };

async function kartuPelaku(id) {
  const { isi } = sheet('Kartu pelaku', '<div class="empty">Memuat…</div>');
  const gambar = (d) => {
    const p = d.pelaku, r = d.rujukan;
    const rp = (n) => n ? 'Rp' + angka(n) : '—';
    isi.innerHTML = `
      <div class="card">${BADGE_CONTOH}
        <div style="font-size:17px;font-weight:700;color:#111827">${E(p.nama_badan_usaha)}</div>
        <div class="small" style="margin-bottom:8px"><span class="bdg">${E(p.info.kode)}</span> ${E(p.kabupaten_kota)} · ${E(p.info.segmen)}</div>
        <div class="kv"><span class="k">Skor prioritas</span><span class="v"><span class="lampu ${E(p.lampu_skor)}"></span> <b>${p.skor ?? '—'}</b> dari 100</span></div>
        <div class="kv"><span class="k">Lama usaha</span><span class="v">${p.lama_usaha ?? '—'} tahun${p.tahun_berdiri ? ` (berdiri ${p.tahun_berdiri})` : ''}</span></div>
        <div class="kv"><span class="k">Frekuensi pembelian</span><span class="v">${angka(p.frekuensi_pembelian, 1)} kali per bulan</span></div>
        <div class="kv"><span class="k">Volume pembelian</span><span class="v">${angka(p.volume_pembelian_ton, 1)} ${E(satuanVol())} per bulan</span></div>
        <div class="kv"><span class="k">Nilai pembelian</span><span class="v">${rp(p.nilai_pembelian_rp)} per bulan</span></div>
        <div class="kv"><span class="k">Jaringan di bawahnya</span><span class="v"><b>${d.multiplier.seluruh}</b> pelaku (${d.multiplier.langsung} langsung)</span></div>
        <div class="kv"><span class="k">Ditangani</span><span class="v">${E(p.kantor_penanganan || '—')}</span></div>
        <div class="kv"><span class="k">Induk</span><span class="v">${d.induk ? E(d.induk.nama_badan_usaha) : '— (puncak rantai)'}</span></div>
        <div class="kv"><span class="k">Alamat</span><span class="v">${E(p.alamat)}</span></div>
        <div class="kv"><span class="k">Data diperbarui</span><span class="v">${E(tanggalID(p.tanggal_pembaruan_data))} · ${p.umur_data} hari lalu</span></div>
      </div>

      <div class="card">
        <div class="kv" style="border:0"><span class="k">Status kunjungan</span>
          <span class="v">${p.sudah_dikunjungi ? '<span class="bdg g">sudah dikunjungi</span>' : '<span class="bdg w">belum dikunjungi</span>'}</span></div>
        <button class="btn ${p.sudah_dikunjungi ? 'sec' : 'pri'} sm" id="btnKunjung" style="width:100%;margin-top:6px">
          ${p.sudah_dikunjungi ? 'Batalkan tanda kunjungan' : 'Tandai sudah dikunjungi'}</button>
      </div>

      ${d.anak.length ? `<h3>Jaringan langsung <span class="sisa">${d.anak.length} pelaku</span></h3>
        <div class="tbl"><table><thead><tr><th>Pelaku</th><th class="r">Volume/bln</th><th class="r">Frek</th></tr></thead>
        <tbody>${d.anak.slice(0, 20).map(x => `<tr class="klik" data-anak="${E(x.id_pelaku)}"><td>${E(x.nama_badan_usaha)}</td>
          <td class="r">${angka(x.volume_pembelian_ton, 1)}</td><td class="r">${angka(x.frekuensi_pembelian, 1)}</td></tr>`).join('')}</tbody></table></div>` : ''}

      ${r ? `<h3>Riwayat pengawalan</h3><div class="card">${BADGE_CONTOH}
        <div class="kv"><span class="k">Tahap terakhir</span><span class="v"><b>${E(r.label_tahap)}</b></span></div>
        <div class="kv"><span class="k">Masuk daftar</span><span class="v">${E(tanggalID(r.tanggal_dirujuk))} · ${r.hari_sejak_rujukan} hari lalu</span></div>
        <div class="kv"><span class="k">Petugas</span><span class="v">${E(r.nama_mantri_penanggung_jawab || '—')}</span></div>
        ${d.riwayat.length ? `<div class="lng" style="margin-top:10px">${d.riwayat.map(x => `<div class="it"><b>${E(x.label)}</b>
          <span>${E(tanggalID(x.waktu))} · ${E(x.oleh)}</span></div>`).join('')}</div>` : ''}</div>` : ''}

      ${d.validasi ? `<h3>Validasi</h3><div class="card">${BADGE_CONTOH}
        <div class="kv"><span class="k">Klaim</span><span class="v">${E(d.validasi.klaim_pelaku)}</span></div>
        <div class="kv"><span class="k">Skor kemiripan</span><span class="v">${d.validasi.skor_kemiripan_nama}</span></div>
        ${d.validasi.alasan_tidak_cocok ? `<div class="kv"><span class="k">Alasan tidak cocok</span><span class="v">${E(d.validasi.alasan_tidak_cocok)}</span></div>` : ''}</div>` : ''}

      ${d.sinyal.length ? `<h3>Sinyal risiko</h3>${d.sinyal.map(s => `<div class="card" style="padding:10px 12px">${BADGE_CONTOH}
        <b>${E(s.jenis.replace(/_/g, ' '))}</b> <span class="bdg n">${E(s.sumber)}</span>
        <div class="small">${E(s.keterangan || '')} · sejak ${E(tanggalID(s.aktif_sejak))}</div></div>`).join('')}` : ''}

      ${tunggu('Nilai simpanan dan pinjaman di BRI', 'bersumber dari sistem bank')}
      <p class="sumber">Pembukaan kartu ini dicatat di <code>jejak_akses</code>.</p>`;

    isi.querySelector('#btnKunjung').onclick = async (ev) => {
      ev.target.disabled = true;
      try {
        await api('tandaiKunjungan', p.id_pelaku, !p.sudah_dikunjungi);
        toast(p.sudah_dikunjungi ? 'Tanda kunjungan dibatalkan' : 'Ditandai sudah dikunjungi');
        gambar(await api('pelaku', p.id_pelaku));
        if (S.layar === 'pipeline') layar_pipeline(); else if (S.layar === 'validasi') layar_validasi();
      } catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
    for (const el of isi.querySelectorAll('[data-anak]')) el.onclick = async () => {
      try { gambar(await api('pelaku', el.dataset.anak)); } catch (e) { toast(e.message, true); }
    };
  };
  try { gambar(await api('pelaku', id)); }
  catch (e) { isi.innerHTML = `<div class="info warn">${E(e.message)}</div>`; }
}
