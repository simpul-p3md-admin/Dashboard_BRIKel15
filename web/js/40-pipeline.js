/* Layar B · Prioritas Kunjungan.
   Diubah atas masukan RO Jakarta (12 Nov 2026): isinya mutu prospek dan urutan siapa
   didatangi lebih dulu, bukan tahapan rujukan. Tahapan lama turun jadi riwayat di kartu pelaku. */
'use strict';

let saringPrioritas = {};

const rupiahSingkat = (n) => {
  if (!n) return '—';
  if (n >= 1e9) return 'Rp' + angka(n / 1e9, 1) + ' M';
  if (n >= 1e6) return 'Rp' + angka(n / 1e6, 0) + ' jt';
  return 'Rp' + angka(n);
};

function barisProspek(p, urutan) {
  return `<div class="tgs${p.sudah_dikunjungi ? ' sudah' : ''}" data-p="${E(p.id)}">
    <span class="umur skor ${E(p.lampu)}"><b>${p.skor === null ? '—' : p.skor}</b><span>skor</span></span>
    <span class="t1">
      <b>${urutan ? `<i class="no">${urutan}</i>` : ''}${E(p.nama)}</b>
      <span>${E(p.kode_lapisan)} · ${E(p.wilayah)} · ${E(p.kantor || 'kantor belum ditentukan')}</span>
      <span class="angka-prospek">${angka(p.volume_ton, 1)} ${E(satuanVol())}/bln · ${angka(p.frekuensi, 1)}×/bln · usaha ${p.lama_usaha ?? '—'} th · ${rupiahSingkat(p.nilai_rp)}</span>
    </span>
    <span class="bdg ${p.sudah_dikunjungi ? 'g' : 'w'}">${p.sudah_dikunjungi ? 'dikunjungi' : 'belum'}</span>
  </div>`;
}

async function layar_pipeline() {
  const d = await api('pipeline', saringPrioritas);
  const agregat = d.tingkat !== 'penuh';
  const s = d.saring || {};
  /* Tampilan pelaksana lapangan: hanya daftar siapa yang didatangi dan tombol isi hasil.
     Tanpa tabel pembagian kantor, tanpa grafik, tanpa penyaring (arahan coach 16 Nov 2026). */
  const pelaksana = ['MANTRI', 'KEPALA_UNIT'].includes(S.saya.peran);
  const kodeL1 = d.perLapisan[0]?.kode || 'distributor';
  const kodeL2 = d.perLapisan[1]?.kode || 'pengecer';

  const chipLapisan = `<div class="chips">
    <button class="chip${!s.lapisan ? ' on' : ''}" data-f="lapisan" data-v="">Semua lapisan</button>
    ${d.pilihan.lapisan.map(l => `<button class="chip${s.lapisan === l.kode ? ' on' : ''}" data-f="lapisan" data-v="${E(l.kode)}">${E(l.kode)}</button>`).join('')}
  </div>`;

  const chipKantor = d.pilihan.kantor.length > 1 ? `<div class="chips">
    <button class="chip${!s.kantor ? ' on' : ''}" data-f="kantor" data-v="">Semua kantor</button>
    ${d.pilihan.kantor.map(k => `<button class="chip${s.kantor === k ? ' on' : ''}" data-f="kantor" data-v="${E(k)}">${E(k)}</button>`).join('')}
  </div>` : '';

  const tabelKantor = `<div class="tbl"><table>
    <thead><tr><th>Kantor penanganan</th><th class="r">Prospek</th><th class="r">Utama</th><th class="r">Belum dikunjungi</th><th class="r">Volume/bln</th><th class="r">Nilai/bln</th></tr></thead>
    <tbody>${d.perKantor.map(k => `<tr><td>${E(k.kantor)}</td><td class="r">${k.jumlah}</td>
      <td class="r"><b>${k.utama}</b></td><td class="r">${k.belum_dikunjungi}</td>
      <td class="r">${angka(k.volume_ton, 0)} ${E(satuanVol())}</td><td class="r">${rupiahSingkat(k.nilai_rp)}</td></tr>`).join('')}</tbody></table></div>`;

  const tabelLapisan = `<div class="tbl"><table>
    <thead><tr><th>Lapisan</th><th>Segmen</th><th class="r">Pelaku</th><th class="r">Volume/bln</th><th class="r">Belum dikunjungi</th></tr></thead>
    <tbody>${d.perLapisan.map(l => `<tr><td><b>${E(l.kode)}</b> <span class="small">${E(l.ket)}</span></td>
      <td>${E(l.segmen)}</td><td class="r">${l.jumlah}</td><td class="r">${angka(l.volume_ton, 0)} ${E(satuanVol())}</td>
      <td class="r">${l.belum_dikunjungi}</td></tr>`).join('')}</tbody></table></div>`;

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">${pelaksana ? 'Yang saya datangi' : 'Prioritas kunjungan'}</h1>
    <p class="ket">${pelaksana
      ? `Daftar di wilayah Anda, urut dari yang paling layak didatangi lebih dulu. Ketuk nama untuk mengisi hasilnya.`
      : `Dari jaringan ${E(d.rantai.nama)} yang terpetakan, siapa yang paling layak didatangi lebih dulu.
         Urutan dihitung dari <b>lama usaha, frekuensi pembelian, dan volume pembelian</b>.
         ${agregat ? 'Peran Anda melihat modul ini pada tingkat <b>agregat</b>: tanpa identitas pelaku.' : ''}`}</p>

    ${kepala(d)}

    ${agregat ? '' : `
      ${pelaksana ? '' : chipLapisan + chipKantor + `
      <div class="saringan">
        <label class="lb">Volume minimal <small>(${E(satuanVol())} per bulan)</small></label>
        <div class="row">
          <input type="number" id="fTon" min="0" step="1" value="${E(s.minTon || '')}" placeholder="mis. 50">
          <button class="chip${s.belumDikunjungi ? ' on' : ''}" id="fBelum">Hanya yang belum dikunjungi</button>
          <button class="btn pri sm" id="fTerap">Terapkan</button>
          <button class="btn sec sm" id="fHapus">Hapus saringan</button>
        </div>
      </div>`}

      ${d.teratasPerLapisan ? d.teratasPerLapisan.map(l => `
        <h3>Didatangi lebih dulu · ${E(l.kode)} <span class="sisa">digarap ${E(l.kantor)}</span></h3>
        ${l.daftar.map((p, i) => barisProspek(p, i + 1)).join('')}`).join('')
      : `<h3>Didatangi lebih dulu <span class="sisa">${d.teratas.length} teratas yang belum didatangi</span></h3>
         ${d.teratas.length ? d.teratas.map((p, i) => barisProspek(p, i + 1)).join('')
           : '<div class="info ok">Semua pelaku dalam saringan ini sudah didatangi.</div>'}`}
      <p class="sumber">Daftar dipisah per lapisan karena skor dinormalkan di dalam lapisannya sendiri —
        satu ${E(kodeL1)} tidak diadu dengan satu ${E(kodeL2)}.${pelaksana ? '' : ' Pilih lapisan di atas untuk melihat satu daftar panjang.'}</p>
    `}

    ${pelaksana ? '' : `
    <h3>Pembagian ke kantor <span class="sisa">dikelola kantor wilayah, dibagikan ke cabang dan unit</span></h3>
    ${tabelKantor}

    <h3>Mutu prospek per lapisan</h3>
    ${tabelLapisan}

    <p class="sumber">Skor menimbang lama usaha ${d.bobot.lama_usaha}, frekuensi ${d.bobot.frekuensi}, volume ${d.bobot.volume}.
      Bobot dan ambang ini <b>usulan tim, belum dikalibrasi</b> — admin dapat mengubahnya di Pengaturan.</p>`}

    ${agregat || pelaksana ? '' : `
      <h3>Seluruh prospek <span class="sisa">${d.prospek.length} pelaku, urut skor</span></h3>
      <div class="tbl"><table>
        <thead><tr><th>#</th><th>Pelaku</th><th>Lapisan</th><th>Kantor</th><th class="r">Usaha</th><th class="r">Frek</th><th class="r">Volume/bln</th><th class="r">Skor</th><th>Kunjungan</th></tr></thead>
        <tbody>${d.prospek.slice(0, 60).map((p, i) => `<tr class="klik" data-p="${E(p.id)}">
          <td>${i + 1}</td><td>${E(p.nama)}</td><td>${E(p.kode_lapisan)}</td><td>${E(p.kantor || '—')}</td>
          <td class="r">${p.lama_usaha ?? '—'} th</td><td class="r">${angka(p.frekuensi, 1)}</td>
          <td class="r">${angka(p.volume_ton, 1)}</td>
          <td class="r"><span class="lampu ${E(p.lampu)}"></span> <b>${p.skor ?? '—'}</b></td>
          <td>${p.sudah_dikunjungi ? '<span class="bdg g">sudah</span>' : '<span class="bdg w">belum</span>'}</td></tr>`).join('')}</tbody></table></div>
      ${d.prospek.length > 60 ? `<p class="sumber">Menampilkan 60 teratas dari ${d.prospek.length}. Persempit dengan penyaring di atas.</p>` : ''}
    `}

    ${pelaksana ? '' : tunggu('Nilai transaksi yang benar-benar lewat kanal BRI',
      'volume dan frekuensi di layar ini berasal dari angka contoh; angka transaksi nyata ada di sistem bank dan di anchor')}
  </section>`;

  for (const el of document.querySelectorAll('[data-p]')) el.onclick = () => kartuPelaku(el.dataset.p);
  for (const el of document.querySelectorAll('[data-f]')) el.onclick = () => {
    const k = el.dataset.f;
    if (el.dataset.v) saringPrioritas[k] = el.dataset.v; else delete saringPrioritas[k];
    layar_pipeline();
  };
  const bBelum = $('#fBelum'), bTerap = $('#fTerap'), bHapus = $('#fHapus');
  if (bBelum) bBelum.onclick = () => {
    if (saringPrioritas.belumDikunjungi) delete saringPrioritas.belumDikunjungi;
    else saringPrioritas.belumDikunjungi = 1;
    layar_pipeline();
  };
  if (bTerap) bTerap.onclick = () => {
    const t = $('#fTon').value.trim();
    if (t) saringPrioritas.minTon = t; else delete saringPrioritas.minTon;
    layar_pipeline();
  };
  if (bHapus) bHapus.onclick = () => { saringPrioritas = {}; layar_pipeline(); };
}
