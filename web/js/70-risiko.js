/* Layar E · Risiko — sinyal per lapisan, tekanan dari luar, indeks berantai. */
'use strict';

async function layar_risiko() {
  const d = await api('risiko');

  const komponen = `<div class="card">
    ${d.komponen.map(k => `<div class="kv">
      <span class="k">${E(k.nama)} <span class="bdg n">bobot ${k.bobot}</span></span>
      <span class="v">${k.nilai === null
        ? `<span style="color:#9ca3af">menunggu akses data · ${E(k.sumber)}</span>`
        : `<b>${angka(k.nilai, 1)}</b> ${BADGE_CONTOH} · ${E(k.sumber)}`}</span></div>`).join('')}
  </div>`;

  const sinyalLapisan = `<div class="tbl"><table>
    <thead><tr><th>Lapisan</th><th class="r">Pelaku</th><th class="r">Bersinyal</th><th class="r">Porsi</th><th>Status</th></tr></thead>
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

  const pantau = d.daftarPantau ? (d.daftarPantau.length ? `<div class="tbl"><table>
      <thead><tr><th>Pelaku</th><th>Lapisan</th><th>Unit</th><th>Sinyal</th><th>Sejak</th><th>Sumber</th></tr></thead>
      <tbody>${d.daftarPantau.map(s => `<tr><td>${E(s.nama)}</td><td>${E(s.kode_lapisan || s.lapisan)}</td><td>${E(s.kantor || '—')}</td>
        <td>${E(s.jenis.replace(/_/g, ' '))}</td><td>${E(tanggalID(s.sejak))}</td><td><span class="bdg n">${E(s.sumber)}</span></td></tr>`).join('')}</tbody></table></div>`
    : '<div class="info ok">Tidak ada pelaku bersinyal dalam lingkup Anda.</div>') : '';

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Risiko ${E(d.rantai.nama)}</h1>
    <p class="ket">Sinyal dini per lapisan dan risiko yang menular antar lapisan.
      ${d.tingkat === 'agregat' ? 'Peran Anda melihat angka agregat' + (d.daftarPantau ? ' ditambah daftar pelaku bersinyal di unit Anda.' : '.') : ''}</p>

    <div class="kepala"><p class="ins">${E(d.insight)}</p></div>

    <h3>Indeks risiko berantai</h3>
    ${gMeteran('Indeks berantai (0–100)', d.indeks.nilai, d.indeks.ambang)}
    <div class="info warn">Indeks <b>tidak dihitung sebagian</b>. Tiga dari empat komponennya belum punya sumber data, jadi menampilkan angka sekarang akan menyesatkan.</div>
    <h3>Komponen indeks <span class="sisa">bobot usulan tim</span></h3>
    ${komponen}
    ${CATATAN_AMBANG}

    <h3>Sinyal per lapisan</h3>
    ${sinyalLapisan}
    <p class="sumber">Sinyal yang terisi hanya yang bersumber <b>publik</b> dan catatan lapangan mantri. Sinyal internal (tunggakan, eksposur) menunggu akses data.</p>

    <h3>Tekanan dari luar <span class="sisa">indikator publik</span></h3>
    ${luar}

    <h3>Konsentrasi per distributor</h3>
    ${tunggu('konsentrasi = eksposur L1 terbesar ÷ total eksposur rantai', d.konsentrasi.alasan)}

    ${d.daftarPantau ? `<h3>Daftar pantau <span class="sisa">${d.daftarPantau.length} pelaku bersinyal</span></h3>${pantau}` : ''}
  </section>`;
}
