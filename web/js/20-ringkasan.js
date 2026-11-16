/* Layar 0 · Ringkasan satu rantai — satu kalimat kesimpulan, tiga angka, bentuk rantainya,
   lalu indikator publik. Sebutan lapisan ikut rantai yang sedang dibuka. */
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
  return daftar.map(i => `<div class="card">${i.keadaan === 'contoh' ? BADGE_CONTOH : BADGE_PUBLIK}
    <div class="small">${E(i.nama)} · ${E(i.periode)}</div>
    <div style="font-size:24px;font-weight:700;color:#111827;margin-top:4px">${angkaPersis(i.nilai)}
      <small style="font-size:13px;color:#6b7280;font-weight:600">${E(i.satuan)}</small>
      ${i.arah ? `<span class="bdg ${i.arah === 'naik' ? 'g' : 'w'}" style="margin-left:6px">${i.arah === 'naik' ? '▲' : '▼'} ${E(i.arah)}</span>` : ''}</div>
    <div class="sumber" style="margin-bottom:0">Sumber: <a href="${E(i.sumber_url)}" target="_blank" rel="noopener">${E(i.sumber_judul)}</a> · diakses ${E(tanggalID(i.tanggal_akses))}</div>
  </div>`).join('');
}

async function layar_ringkasan() {
  const d = await api('ringkasan');
  S.data.ringkasan = d;
  const r = d.rantai;

  /* Lampu lima modul dihapus dari layar ini (arahan coach 16 Nov 2026): isinya
     mengulang menu kiri dan membuat pembaca harus membaca keterangan dulu sebelum
     sampai ke intinya. Kesiapan tiap modul tetap terlihat saat layarnya dibuka. */
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">${E(r.nama)}</h1>
    <p class="ket">${E(r.anchor)} · wilayah yang Anda pegang: <b>${E(S.saya.lingkup)}</b></p>

    ${kepala(d)}

    <h3>Rantai distribusi${d.didaftarkan ? ` <span class="sisa">dari ${angka(d.didaftarkan)} pelaku menurut anchor</span>` : ''}</h3>
    ${blokRantai(d.perLapisan)}
    <p class="sumber">${E(r.label_status)}. Sumber daftar: ${E(r.sumber)}.
      Jumlah pelaku di layar ini adalah <b>angka contoh</b>.</p>

    <h3>Tekanan dari luar <span class="sisa">indikator publik</span></h3>
    ${blokIndikator(d.indikator)}
    <p class="sumber">Setiap angka di layar ini punya baris di tabel <code>indikator_publik</code> atau dihitung dari basis data;
      tidak ada angka yang ditulis langsung di kode tampilan.</p>
    ${LEGENDA_LABEL}
  </section>`;
}
