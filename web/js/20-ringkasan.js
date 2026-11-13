/* Layar 0 · Ringkasan — rantai anchor→PUD→PPTS→petani, prospek utama, lampu lima modul, indikator publik. */
'use strict';

function blokRantai(perLapisan) {
  const maks = Math.max(1, ...perLapisan.map(l => l.jumlah));
  return `<div class="rantai">${perLapisan.map(l => `
    <div class="lap ${l.lapisan}">
      <span class="kd">${E(l.kode)}</span>
      <span class="nm"><b>${E(l.nama)}</b><small>${E(l.ket)} · ditangani ${E(l.kantor)}</small></span>
      <span class="btg"><i style="width:${Math.round(l.jumlah / maks * 100)}%"></i></span>
      <span class="jml">${angka(l.jumlah)}</span>
    </div>`).join('')}</div>`;
}

function blokIndikator(daftar) {
  return daftar.map(i => `<div class="card">${i.keadaan === 'contoh' ? BADGE_CONTOH : ''}
    <div class="small">${E(i.nama)} · ${E(i.periode)}</div>
    <div style="font-size:24px;font-weight:700;color:#111827;margin-top:4px">${angka(i.nilai, 1)}
      <small style="font-size:13px;color:#6b7280;font-weight:600">${E(i.satuan)}</small>
      ${i.arah ? `<span class="bdg ${i.arah === 'naik' ? 'g' : 'w'}" style="margin-left:6px">${i.arah === 'naik' ? '▲' : '▼'} ${E(i.arah)}</span>` : ''}</div>
    <div class="sumber" style="margin-bottom:0">Sumber: <a href="${E(i.sumber_url)}" target="_blank" rel="noopener">${E(i.sumber_judul)}</a> · diakses ${E(tanggalID(i.tanggal_akses))}</div>
  </div>`).join('');
}

async function layar_ringkasan() {
  const d = await api('ringkasan');
  S.data.ringkasan = d;
  const lampu = d.lampuModul.map(m => `<div class="card" style="margin-bottom:0">
    ${m.keadaan === 'contoh' ? BADGE_CONTOH : ''}
    <div class="small"><span class="lampu ${E(m.lampu)}"></span> Modul ${E(m.modul)} · ${E(m.nama)}</div>
    <div style="font-size:22px;font-weight:700;margin-top:6px;color:${m.lampu === 'tunggu' ? '#9ca3af' : '#111827'}">
      ${m.nilai === null ? '<span style="font-size:14px">menunggu data</span>' : angka(m.nilai, 1)}</div>
    <div class="cat small" style="font-size:11.5px">${E(m.satuan)}${m.akses === 'agregat' ? ' · hanya agregat' : ''}</div>
  </div>`).join('');

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal"><span class="kd">0 ·</span> Ringkasan</h1>
    <p class="ket">Posisi jaringan Pupuk Kujang dan prospeknya dalam lingkup peran Anda: <b>${E(S.saya.lingkup)}</b>.</p>
    ${pita(d.pita)}

    <div class="kotak4">
      <div><b>${angka(d.totalPelaku)}</b><span>pelaku terpetakan</span></div>
      <div><b>${angka(d.prospekUtama)}</b><span>prospek utama</span></div>
      <div><b>${angka(d.belumDikunjungi)}</b><span>belum dikunjungi</span></div>
      <div><b>${d.cakupan === null ? '—' : angka(d.cakupan, 1) + '%'}</b><span>cakupan pemetaan</span></div>
    </div>

    <h3>Rantai distribusi <span class="sisa">dari ${angka(d.didaftarkan)} pelaku yang didaftarkan anchor</span></h3>
    ${blokRantai(d.perLapisan)}
    <p class="sumber">Rantai mengikuti keterangan RO Jakarta (12 November 2026): Pupuk Kujang → PUD → PPTS → petani.
      Jumlah pelaku adalah <b>data contoh</b>.</p>

    <h3>Lampu status lima modul</h3>
    <div class="mtk">${lampu}</div>
    ${CATATAN_AMBANG}

    <h3>Tekanan dari luar <span class="sisa">indikator publik</span></h3>
    ${blokIndikator(d.indikator)}
    <p class="sumber">Setiap angka di layar ini punya baris di tabel <code>indikator_publik</code> atau dihitung dari basis data;
      tidak ada angka yang ditulis langsung di kode tampilan.</p>
  </section>`;
}
