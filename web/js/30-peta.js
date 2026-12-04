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
  return `<div class="gfk">${BADGE_CONTOH}<div class="jd">Sebaran usaha${bisaKlik ? '. Klik titik untuk membuka kartunya' : ' (jumlah saja, tanpa nama)'}</div>
    <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="Sebaran usaha">
      <rect x="${tepi}" y="${tepi}" width="${w - tepi * 2}" height="${h - tepi * 2}" fill="#fafbfd" stroke="#e5e7eb" rx="8"/>
      ${jaring}${titikSvg}
      <text x="${tepi + 6}" y="${h - tepi - 8}" font-size="10" fill="#9ca3af">letak perkiraan, bukan peta berskala</text>
    </svg><div class="legenda">${legenda}</div></div>`;
}

function gPohon(pohon) {
  const anak = (induk) => pohon.filter(p => p.induk === induk);
  const simpul = (p, dalam) => {
    const ank = anak(p.id);
    const kepala = `<div class="nd" tabindex="0" data-p="${E(p.id)}"><span class="kd ${p.lapisan}">${E(KODE_LAPISAN[p.lapisan])}</span>
      <span class="nm">${E(p.nama)}</span>${ank.length ? `<span class="bdg n">${ank.length}</span>` : ''}</div>`;
    if (!ank.length) return kepala;
    if (dalam >= 1) return `<details><summary style="font-size:13px;list-style:none">${kepala}</summary>
      <div class="ank">${ank.map(x => simpul(x, dalam + 1)).join('')}</div></details>`;
    return kepala + `<div class="ank">${ank.map(x => simpul(x, dalam + 1)).join('')}</div>`;
  };
  const akar = pohon.filter(p => !p.induk || !pohon.some(x => x.id === p.induk));
  return `<div class="gfk pohon">${BADGE_CONTOH}<div class="jd">Susunan jaringan. Klik ${E(kodeLapisan('L1'))} untuk membuka jaringannya</div>${akar.map(p => simpul(p, 0)).join('')}</div>`;
}

async function layar_peta() {
  const d = await api('peta');
  const agregat = d.tingkat !== 'penuh';
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Peta ${E(d.rantai.nama)}</h1>
    ${caraBaca('peta', [
      'Setiap titik adalah satu usaha di jaringan ' + d.rantai.nama + '. Warnanya menunjukkan jenisnya: distributor, pengecer, atau usaha paling bawah.',
      'Wilayah yang lebih gelap berisi lebih banyak calon nasabah. Perbesar peta untuk turun ke kabupaten, lalu kecamatan dan desa di Pulau Jawa.',
      'Klik wilayah untuk melihat siapa saja di dalamnya, klik titik untuk membuka kartunya.',
    ])}
    <div class="kepala"><p class="ins">${E(d.insight)}</p></div>
    ${agregat ? '<p class="ket">Peran Anda melihat jumlah saja, tanpa nama usaha.</p>' : ''}

    <div id="petaRantai"><div class="empty">Memuat peta…</div></div>

    <details class="lk-rinci"><summary>Jumlah per kabupaten (${d.perWilayah.length})</summary>
      <div class="tbl"><table><thead><tr><th>Kabupaten / kota</th><th class="r">Calon nasabah</th></tr></thead>
        <tbody>${d.perWilayah.map(w => `<tr><td>${E(w.wilayah)}</td><td class="r">${angka(w.jumlah)}</td></tr>`).join('')}</tbody></table></div>
    </details>
    ${d.pohon ? `<details class="lk-rinci"><summary>Daftar lengkap jaringannya</summary>${gPohon(d.pohon)}</details>` : ''}
  </section>`;

  for (const el of document.querySelectorAll('[data-p]')) el.onclick = (ev) => { ev.stopPropagation(); kartuPelaku(el.dataset.p); };

  /* Peta satelit, titik diwarnai menurut lapisan. Bila pustaka peta tidak bisa dimuat,
     sebaran titik versi sederhana tetap ditampilkan. */
  const lapisan = S.saya.lapisan || {};
  try {
    await PetaIndonesia.buat($('#petaRantai'), {
      titik: d.titik.map(t => ({ ...t, keterangan: (lapisan[t.lapisan] ? lapisan[t.lapisan].kode : '') + ' · ' })),
      tinggi: window.innerWidth < 640 ? 420 : Math.max(460, Math.min(680, window.innerHeight - 250)),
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
  const { isi } = sheet('Kartu calon nasabah', '<div class="empty">Memuat…</div>');
  const gambar = (d) => {
    const p = d.pelaku, r = d.rujukan;
    const rp = (n) => n ? 'Rp' + angka(n) : '—';
    const rantaiNama = S.saya.rantai ? S.saya.rantai.nama : '';
    const hasilKini = d.validasi && p.sudah_dikunjungi
      ? (d.validasi.skor_kemiripan_nama >= 90 ? 'cocok' : d.validasi.skor_kemiripan_nama < 70 ? 'tidak_cocok' : null) : null;
    const bolehIsi = S.saya.akses.B === 'penuh' && p.lapisan !== 'L0';
    const layak = p.skor === null || p.skor === undefined ? 'belum ada datanya' : p.skor >= 70 ? 'termasuk paling layak didatangi'
      : p.skor >= 40 ? 'layak dipertimbangkan' : 'belum perlu didahulukan';
    /* Anchor tidak menerima nilai prioritas dan status kunjungan BRI (audit putaran 2). */
    const anchor = S.saya.peran === 'PRINCIPAL';
    /* Urutan dibalik (audit 16 Nov 2026): tindakan di atas, keterangan di bawah. */
    isi.innerHTML = `
      <div class="kp-kepala">
        <b>${E(p.nama_badan_usaha)}</b>
        <span>${E(p.info.kode)} · ${E(rantaiNama)} · ${E(p.kabupaten_kota)}</span>
      </div>
      ${tigaNama(d.tanggungJawab)}
      ${anchor ? '' : bolehIsi ? '<div id="kpHasil"></div>' : `<div class="kv"><span class="k">Kunjungan</span><span class="v">${p.sudah_dikunjungi ? '<span class="bdg g">sudah didatangi</span>' : '<span class="bdg n">belum didatangi</span>'}</span></div>`}
      ${d.penilaian && !bolehIsi ? `<div class="kv"><span class="k">Penilaian</span><span class="v">${d.penilaian.layak ? '<span class="bdg g">layak</span>' : '<span class="bdg b">tidak layak</span>'}
        ${d.penilaian.alasan ? E(d.penilaian.alasan) : ''} · oleh ${E(d.penilaian.oleh)}, ${d.penilaian.status === 'menunggu' ? 'menunggu pemutus' : d.penilaian.status === 'cek_ulang' ? 'diminta cek ulang' : (d.penilaian.status === 'diubah' ? 'diubah ' : 'disahkan ') + E(d.penilaian.pemutus || '')}</span></div>` : ''}
      ${d.telatBayar && d.telatBayar.length ? `<div class="kv"><span class="k">Telat bayar</span><span class="v">${d.telatBayar.map(b => `${E(b.periode)}: <b>${b.hari ? angka(b.hari) + ' hari' : 'tepat waktu'}</b>`).join(' · ')}</span></div>` : ''}
      ${anchor || p.lapisan === 'L0' ? '' : `<div class="lk-kenapa"><b>Kenapa didahulukan</b>
        <span>Nilai prioritas ${p.skor ?? '—'} dari 100, ${layak}. Usaha ${p.lama_usaha ?? '—'} tahun, belanja ${angka(p.frekuensi_pembelian, 0)} kali sebulan.</span></div>`}
      ${p.lat && bolehIsi ? tombolArah(p.lat, p.lng) : ''}

      <details class="lk-rinci" open><summary>Rincian usaha</summary>
        ${p.lapisan === 'L0' ? '' : `<div class="kv"><span class="k">Belanja per bulan</span><span class="v">${angka(p.volume_pembelian_ton, 1)} ${E(satuanVol())} · ${rp(p.nilai_pembelian_rp)}</span></div>
        <div class="kv"><span class="k">Membeli dari</span><span class="v">${d.induk ? E(d.induk.nama_badan_usaha) : '—'}</span></div>`}
        <div class="kv"><span class="k">Menjual ke</span><span class="v"><b>${d.multiplier.seluruh}</b> usaha di bawahnya</span></div>
        ${anchor ? '' : `<div class="kv"><span class="k">Ditangani oleh</span><span class="v">${E(p.kantor_penanganan || '—')}</span></div>`}
        <div class="kv"><span class="k">Alamat</span><span class="v">${E(p.alamat)}</span></div>
        <div class="kv"><span class="k">Data diperbarui</span><span class="v">${E(tanggalID(p.tanggal_pembaruan_data))}</span></div>
      </details>

      ${d.anak.length ? `<h3>Menjual ke <span class="sisa">${d.anak.length} usaha langsung</span></h3>
        <div class="tbl"><table><thead><tr><th>Usaha</th><th class="r">Belanja/bulan</th><th class="r">Kali/bulan</th></tr></thead>
        <tbody>${d.anak.slice(0, 20).map(x => `<tr class="klik" tabindex="0" data-anak="${E(x.id_pelaku)}"><td>${E(x.nama_badan_usaha)}</td>
          <td class="r">${angka(x.volume_pembelian_ton, 1)}</td><td class="r">${angka(x.frekuensi_pembelian, 1)}</td></tr>`).join('')}</tbody></table></div>` : ''}

      ${r ? `<details class="lk-rinci"><summary>Riwayat kunjungan</summary><div class="card">${BADGE_CONTOH}
        <div class="kv"><span class="k">Tahap terakhir</span><span class="v"><b>${E(r.label_tahap)}</b></span></div>
        <div class="kv"><span class="k">Masuk daftar</span><span class="v">${E(tanggalID(r.tanggal_dirujuk))} · ${r.hari_sejak_rujukan} hari lalu</span></div>
        <div class="kv"><span class="k">Petugas</span><span class="v">${E(r.nama_mantri_penanggung_jawab || '—')}</span></div>
        ${d.riwayat.length ? `<div class="lng" style="margin-top:10px">${d.riwayat.map(x => `<div class="it"><b>${E(x.label)}</b>
          <span>${E(tanggalID(x.waktu))} · ${E(x.oleh)}</span></div>`).join('')}</div>` : ''}</div></details>` : ''}

      ${d.sinyal.length ? `<div class="info warn" style="margin-top:10px"><b>Perlu hati-hati.</b>
        ${d.sinyal.map(s => `${E(s.keterangan || s.jenis.replace(/_/g, ' '))} (sejak ${E(tanggalID(s.aktif_sejak))})`).join('; ')}</div>` : ''}

      ${d.validasi ? `<details class="lk-rinci"><summary>Pencocokan dengan daftar anchor</summary>
        <div class="kv"><span class="k">Pengakuan usaha ini</span><span class="v">${E(d.validasi.klaim_pelaku)}</span></div>
        <div class="kv"><span class="k">Kemiripan nama</span><span class="v">${d.validasi.skor_kemiripan_nama} dari 100</span></div>
        ${d.validasi.alasan_tidak_cocok ? `<div class="kv"><span class="k">Alasan tidak cocok</span><span class="v">${E(d.validasi.alasan_tidak_cocok)}</span></div>` : ''}</details>` : ''}

      <p class="sumber">JARI tidak tersambung ke sistem inti bank, jadi simpanan dan pinjaman di BRI tidak ditampilkan. Pembukaan kartu ini tercatat.</p>`;

    if (bolehIsi) blokHasil(isi.querySelector('#kpHasil'), {
      id: p.id_pelaku, sudah: !!p.sudah_dikunjungi, hasil: hasilKini, adaFoto: !!d.adaFoto,
      alasanTidakCocok: d.validasi ? d.validasi.alasan_tidak_cocok : null, rantaiNama,
      penilaian: d.penilaian, pemutus: d.tanggungJawab ? d.tanggungJawab.pemutus : null,
    }, {
      bolehHasil: S.saya.akses.C === 'penuh',
      setelah: async () => {
        gambar(await api('pelaku', p.id_pelaku));
        if (S.layar === 'pipeline') layar_pipeline(); else if (S.layar === 'validasi') layar_validasi();
      },
    });
    for (const el of isi.querySelectorAll('[data-anak]')) el.onclick = async () => {
      try { gambar(await api('pelaku', el.dataset.anak)); } catch (e) { toast(e.message, true); }
    };
  };
  try { gambar(await api('pelaku', id)); }
  catch (e) { isi.innerHTML = `<div class="info warn">${E(e.message)}</div>`; }
}
