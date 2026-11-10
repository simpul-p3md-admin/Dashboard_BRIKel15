/* Layar 0 · Ringkasan — rantai, rujukan aktif, lampu 5 modul, indikator publik. */
'use strict';

const NAMA_LAPISAN = {
  L0: ['Principal / anchor', 'puncak rantai, nasabah Corporate Banking'],
  L1: ['Distributor', 'jaringan utama principal'],
  L2: ['Cabang distributor', 'penyalur wilayah'],
  L3: ['Kios / pengecer', 'dilayani BRI Unit'],
};

function blokRantai(perLapisan) {
  const maks = Math.max(1, ...perLapisan.map(l => l.jumlah));
  return `<div class="rantai">${perLapisan.map(l => `
    <div class="lap ${l.lapisan}">
      <span class="kd">${l.lapisan}</span>
      <span class="nm"><b>${E(NAMA_LAPISAN[l.lapisan][0])}</b><small>${E(NAMA_LAPISAN[l.lapisan][1])}</small></span>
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
    <p class="ket">Posisi rantai dan pipeline dalam lingkup peran Anda: <b>${E(S.saya.lingkup)}</b>.</p>
    ${pita(d.pita)}

    <div class="kotak4">
      <div><b>${angka(d.totalPelaku)}</b><span>pelaku terpetakan</span></div>
      <div><b>${angka(d.rujukanAktif)}</b><span>rujukan aktif</span></div>
      <div><b>${d.kedalaman}/4</b><span>lapisan terisi</span></div>
      <div><b>${d.cakupan === null ? '—' : angka(d.cakupan, 1) + '%'}</b><span>cakupan pemetaan</span></div>
    </div>

    <h3>Rantai L0 → L3 <span class="sisa">dari ${angka(d.didaftarkan)} pelaku yang didaftarkan principal</span></h3>
    ${blokRantai(d.perLapisan)}

    <h3>Lampu status lima modul</h3>
    <div class="mtk">${lampu}</div>
    ${CATATAN_AMBANG}

    <h3>Tekanan dari luar <span class="sisa">indikator publik</span></h3>
    ${blokIndikator(d.indikator)}
    <p class="sumber">Setiap angka di layar ini punya baris di tabel <code>indikator_publik</code> atau dihitung dari basis data; tidak ada angka yang ditulis langsung di kode tampilan.</p>
  </section>`;
}
