/* Layar 0 · Ringkasan satu rantai — satu kalimat kesimpulan, tiga angka, bentuk rantainya,
   lalu indikator publik. Sebutan lapisan ikut rantai yang sedang dibuka. */
'use strict';

function blokRantai(perLapisan) {
  const maks = Math.max(1, ...perLapisan.map(l => l.jumlah));
  /* Seberapa jauh tiap tingkat sudah dilayani bank (arahan Mas Dio 17 Nov 2026), jumlah saja. */
  return `<div class="rantai">${perLapisan.map(l => `
    <div class="lap ${l.lapisan}">
      <span class="kd">${E(l.kode)}</span>
      <span class="nm"><b>${E(l.nama)}</b><small>ditangani ${E(l.kantor)}${l.porsiDidatangi !== null && l.porsiDidatangi !== undefined && l.jumlah
        ? ` · ${angka(Math.round(l.porsiDidatangi))}% sudah didatangi bank · ${angka(l.layak || 0)} dinilai layak` : ''}</small></span>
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
  /* Indikator ekonomi dipindah ke layar Risiko (audit 16 Nov 2026): di sini ia membuat
     layar perlu digulir dan tidak mengubah keputusan siapa yang didatangi. */
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">${E(r.nama)}</h1>
    <p class="ket">${E(r.anchor)} · wilayah Anda: <b>${E(S.saya.lingkup)}</b></p>
    ${caraBaca('ringkasan', [
      'Kalimat paling atas adalah kesimpulan untuk rantai ' + r.nama + ' di wilayah Anda.',
      'Di bawahnya bentuk rantainya: perusahaan induk di puncak, lalu distributor, pengecer, dan usaha paling bawah. Angka di kanan adalah jumlah usahanya.',
      'Pindah rantai lewat tombol nama rantai di kepala halaman.',
    ])}
    ${S.saya.peran === 'PRINCIPAL' ? '<div id="rgResume"></div>' : ''}
    ${kepala(d)}

    <h3>Susunan jaringan${d.didaftarkan ? ` <span class="sisa">${angka(d.didaftarkan)} usaha menurut anchor</span>` : ''}</h3>
    ${blokRantai(d.perLapisan)}
    <p class="sumber">${E(r.label_status)}. Daftar aslinya dari: ${E(r.sumber)}.</p>
  </section>`;
  blokResume($('#rgResume'));
}
