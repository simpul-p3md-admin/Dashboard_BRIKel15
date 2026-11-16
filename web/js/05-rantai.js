/* Layar pemilih rantai dan layar lintas rantai.

   Pola pengawalan ini berlaku untuk tiap nasabah korporasi yang punya jaringan
   distribusi, bukan hanya pupuk. Pupuk Kujang dikerjakan lebih dulu karena daftar
   distributor dan kiosnya terbuka untuk umum, jadi bisa dipetakan tanpa data internal. */
'use strict';

function kartuRantai(k) {
  const lapisan = k.lapisan.map(l => `<span>${E(l)}</span>`).join('<i>→</i>');
  return `<button class="kartu-rantai${k.aktif ? ' on' : ''}" data-r="${E(k.id)}">
    <span class="jd"><b>${E(k.nama)}</b>${lencanaRantai(k)}</span>
    <span class="an">${E(k.anchor)} · ${E(k.sektor)}</span>
    <span class="lp">${lapisan}</span>
    <span class="ag">${k.terpetakan
      ? `<b>${angka(k.terpetakan)}</b> calon nasabah terpetakan`
        + (k.cakupan === null ? '' : ` · ${angka(k.cakupan, 1)}% dari daftar anchor`)
        + ` · ${angka(k.didatangi)} sudah didatangi`
      : 'belum dipetakan — baru anchornya yang ada'}</span>
    <span class="ct">${E(k.catatan || '')}</span>
    <span class="sm">Sumber daftar: ${E(k.sumber)}</span>
  </button>`;
}

async function layar_rantai() {
  const d = await api('daftarRantai');
  const terisi = d.kartu.filter(k => k.terpetakan > 0);
  const porsi = (k) => k.didatangi / k.terpetakan;
  const terdiam = terisi.slice().sort((x, y) => porsi(x) - porsi(y))[0];
  const menunggu = d.kartu.filter(k => k.status_data !== 'terbuka').length;
  /* Kalimat lama ("sisanya kerangkanya siap, daftar pelakunya belum ada") tidak benar lagi
     sejak kelima rantai diisi angka contoh (16 Nov 2026). */
  const kalimat = !terisi.length ? 'Belum ada rantai yang dipetakan.'
    : `${terisi.length} rantai terpetakan. Paling sedikit didatangi: ${terdiam.nama} `
      + `(${angka(terdiam.didatangi)} dari ${angka(terdiam.terpetakan)}).`
      + (menunggu ? ` ${menunggu} rantai masih perlu meminta daftar aslinya ke anchor.` : '');

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Pilih rantai</h1>
    <p class="ket">Satu rantai adalah satu perusahaan induk (anchor) beserta jaringan distribusinya.
      Pilih rantai yang mau dibuka; seluruh layar berikutnya mengikuti pilihan ini.</p>

    <div class="kepala">
      <p class="ins">${E(kalimat)}</p>
    </div>

    <div class="grid-rantai">${d.kartu.map(kartuRantai).join('')}</div>

    <p class="sumber">Lapisan tiap rantai berbeda sebutannya karena memang bukan hal yang sama:
      kios pupuk, toko bangunan, grosir, pengepul, dan apotek. Yang sama adalah polanya, yaitu
      daftar pelaku turun dari Corporate Banking ke kantor wilayah, cabang, dan unit, lalu status
      garapannya naik kembali.</p>
    ${LEGENDA_LABEL}
  </section>`;

  for (const b of document.querySelectorAll('[data-r]')) b.onclick = async () => {
    await api('pilihRantai', b.dataset.r);
    await segarkanRantai('ringkasan');
  };
}

async function layar_lintas() {
  const d = await api('lintasRantai');

  const baris = d.baris.map(b => `<tr${b.terpetakan > 0 ? '' : ' class="redup"'}>
    <td><b>${E(b.nama)}</b><span class="sub">${E(b.anchor)}</span></td>
    <td>${lencanaRantai(b)}</td>
    <td class="r">${b.terpetakan ? angka(b.terpetakan) : '—'}</td>
    <td class="r">${b.cakupan === null ? '—' : angka(b.cakupan, 1) + '%'}</td>
    <td class="r">${b.terpetakan ? angka(b.prospek_utama) : '—'}</td>
    <td class="r">${b.terpetakan ? angka(b.belum_didatangi) : '—'}</td>
    <td class="r">${b.porsi_belum === null ? '—' : angka(b.porsi_belum, 1) + '%'}</td>
    <td><button class="btn sec sm" data-buka="${E(b.id)}">Buka</button></td>
  </tr>`).join('');

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Lintas rantai</h1>
    <p class="ket">Satu baris per rantai, tanpa daftar nama. Pertanyaannya satu:
      rantai mana yang paling tertinggal.</p>

    ${kepala(d)}

    <div class="tbl"><table>
      <thead><tr>
        <th>Rantai</th><th>Kesiapan daftar</th><th class="r">Terpetakan</th>
        <th class="r">Cakupan</th><th class="r">Layak didahulukan</th>
        <th class="r">Belum didatangi</th><th class="r">Porsi belum</th><th></th>
      </tr></thead><tbody>${baris}</tbody>
    </table></div>

    <p class="sumber">Cakupan dihitung terhadap jumlah pelaku menurut anchor. Rantai yang belum
      dipetakan tetap ditampilkan supaya besarnya pekerjaan yang menunggu ikut terlihat, bukan
      disembunyikan.</p>
    ${LEGENDA_LABEL}
  </section>`;

  for (const b of document.querySelectorAll('[data-buka]')) b.onclick = async () => {
    await api('pilihRantai', b.dataset.buka);
    await segarkanRantai('ringkasan');
  };
}
