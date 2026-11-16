/* Layar E · Risiko — sinyal per lapisan, tekanan dari luar, indeks berantai. */
'use strict';

let pantauSemua = false;
async function layar_risiko() {
  const d = await api('risiko');

  const komponen = `<div class="card">
    ${d.komponen.map(k => `<div class="kv">
      <span class="k">${E(k.nama)} <span class="bdg n">bobot ${k.bobot}</span></span>
      <span class="v">${k.nilai === null
        ? `<span style="color:#9ca3af">belum ada datanya · ${E(k.sumber)}</span>`
        : `<b>${angka(k.nilai, 1)}</b> ${BADGE_CONTOH} · ${E(k.sumber)}`}</span></div>`).join('')}
  </div>`;

  const sinyalLapisan = `<div class="tbl"><table>
    <thead><tr><th>Tingkat</th><th class="r">Usaha</th><th class="r">Punya catatan</th><th class="r">Porsi</th><th>Status</th></tr></thead>
    <tbody>${d.perLapisan.map(l => `<tr><td><b>${E(l.kode)}</b></td><td class="r">${l.total}</td><td class="r">${l.bersinyal}</td>
      <td class="r">${l.persen === null ? '—' : angka(l.persen, 1) + '%'}</td>
      <td><span class="lampu ${E(l.lampu)}"></span> ${l.lampu === 'tunggu' ? '—' : E(l.lampu)}</td></tr>`).join('')}</tbody></table></div>`;

  const luar = d.tekananLuar.map(i => `<div class="card">${i.keadaan === 'contoh' ? BADGE_CONTOH : BADGE_PUBLIK}
    <div class="small">${E(i.nama)} · ${E(i.periode)}</div>
    <div style="font-size:22px;font-weight:700;color:#111827;margin-top:4px">${angkaPersis(i.nilai)}
      <small style="font-size:13px;color:#6b7280;font-weight:600">${E(i.satuan)}</small>
      ${i.arah ? `<span class="bdg ${i.arah === 'naik' ? 'g' : 'w'}" style="margin-left:6px">${i.arah === 'naik' ? '▲' : '▼'} ${E(i.arah)}</span>` : ''}</div>
    <div class="sumber" style="margin-bottom:0">Sumber: <a href="${E(i.sumber_url)}" target="_blank" rel="noopener">${E(i.sumber_judul)}</a> · diakses ${E(tanggalID(i.tanggal_akses))}</div>
  </div>`).join('');

  const tampilPantau = d.daftarPantau ? (pantauSemua ? d.daftarPantau : d.daftarPantau.slice(0, 10)) : [];
  const pantau = d.daftarPantau ? (d.daftarPantau.length ? `<div class="tbl"><table>
      <thead><tr><th>Usaha</th><th>Catatan</th><th>Ditangani</th><th>Sejak</th></tr></thead>
      <tbody>${tampilPantau.map(s => `<tr class="klik" data-p="${E(s.id_pelaku)}"><td><b>${E(s.nama)}</b><span class="sub">${E(s.kode_lapisan || s.lapisan)}</span></td>
        <td>${E(s.keterangan || s.jenis.replace(/_/g, ' '))}</td><td>${E(s.kantor || '—')}</td>
        <td>${E(tanggalID(s.sejak))}</td></tr>`).join('')}</tbody></table></div>
      ${d.daftarPantau.length > 10 ? `<button class="btn sec" id="pSemua" style="margin-top:8px">${pantauSemua ? 'Tampilkan 10 saja' : `Tampilkan semua (${d.daftarPantau.length})`}</button>` : ''}`
    : '<div class="info ok">Tidak ada usaha dengan catatan lapangan dalam wilayah Anda.</div>') : '';

  /* Kebocoran digabung ke sini (audit 16 Nov 2026). Hanya peran yang boleh melihatnya. */
  let bocor = null;
  if (S.saya.akses.D !== 'tidak') { try { bocor = await api('kebocoran'); } catch {} }

  /* Audit 16 Nov 2026: layar ini dulu dibuka dengan meteran besar yang kosong dan rumus
     "eksposur L1 ÷ total eksposur rantai". Sekarang yang perlu ditindaklanjuti di atas,
     yang belum bisa dihitung ditulis dalam kalimat, rinciannya dilipat. */
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Risiko ${E(d.rantai.nama)}</h1>
    ${caraBaca('risiko', [
      'Paling atas: usaha yang punya catatan dari lapangan, misalnya penjualannya turun atau stoknya lambat berputar. Mereka perlu diwaspadai.',
      'Di tengah: empat angka ekonomi dari Bank Indonesia dan BPS. Ini satu-satunya angka sungguhan di aplikasi.',
      'Paling bawah: hal yang belum bisa dihitung karena datanya ada di sistem bank, ditulis apa adanya.',
    ])}
    <div class="kepala"><p class="ins">${E(d.insight)}</p></div>

    ${d.daftarPantau ? `<h3>Perlu diwaspadai <span class="sisa">${d.daftarPantau.length} usaha</span></h3>${pantau}` : ''}

    <h3>Kondisi ekonomi <span class="sisa">sumber umum</span></h3>
    <div class="grid-indikator">${luar}</div>

    <h3>Menunggu data bank</h3>
    <div class="belum-bisa">
      <div><b>Risiko yang merembet ke usaha lain di jaringannya</b><span>Tiga dari empat bahannya ada di sistem bank: tunggakan pengecer, tunggakan usaha paling bawah, dan turunnya transaksi distributor. Kalau dihitung sebagian, hasilnya menyesatkan.</span></div>
      ${bocor ? `<div><b>Transaksi yang lari ke bank lain</b><span>${E(bocor.insight)}</span></div>` : ''}
      <div><b>Ketergantungan pada satu distributor</b><span>Butuh data pinjaman per distributor dari sistem bank.</span></div>
    </div>

    <details class="lk-rinci"><summary>Rincian untuk pengelola risiko</summary>
      <h3>Bahan penilaian risiko <span class="sisa">bobot usulan tim</span></h3>
      ${komponen}
      <h3>Catatan lapangan per tingkat jaringan</h3>
      ${sinyalLapisan}
    </details>
  </section>`;
  for (const tr of document.querySelectorAll('tr[data-p]')) tr.onclick = () => kartuPelaku(tr.dataset.p);
  const ps = $('#pSemua');
  if (ps) ps.onclick = () => { pantauSemua = !pantauSemua; layar_risiko(); };
}
