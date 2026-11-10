/* Layar B · Pipeline — layar yang dipakai setiap hari. Tugas hari ini didahulukan. */
'use strict';

let saringPipeline = {};

function barisTugas(t) {
  return `<div class="tgs${t.lewat_tenggat ? ' lewat' : ''}" data-r="${E(t.id_rujukan)}">
    <span class="umur"><b>${t.umur}</b><span>hari</span></span>
    <span class="t1"><b>${E(t.nama)}</b><span>${E(t.wilayah)} · ${E(t.unit)} · ${E(t.mantri || 'belum ada mantri')}</span></span>
    <span class="bdg ${t.tahap === 'dirujuk' ? 'w' : ''}">${E(t.label_tahap)}</span>
  </div>`;
}

async function layar_pipeline() {
  const d = await api('pipeline', saringPipeline);
  const agregat = d.tingkat !== 'penuh';

  const tabelWilayah = `<div class="tbl"><table>
    <thead><tr><th>Wilayah</th><th class="r">Dirujuk</th><th class="r">Dikunjungi</th><th class="r">Rekening</th><th class="r">Debitur</th><th class="r">Mangkrak</th></tr></thead>
    <tbody>${d.perWilayah.map(w => `<tr><td>${E(w.wilayah)}</td><td class="r">${w.dirujuk}</td><td class="r">${w.dikunjungi}</td>
      <td class="r">${w.rekening}</td><td class="r">${w.debitur}</td>
      <td class="r"${w.mangkrak ? ' style="color:#b91c1c;font-weight:700"' : ''}>${w.mangkrak}</td></tr>`).join('')}</tbody></table></div>`;

  const chipWilayah = d.wilayahTersedia.length > 1 ? `<div class="chips">
    <button class="chip${!saringPipeline.wilayah ? ' on' : ''}" data-w="">Semua wilayah</button>
    ${d.wilayahTersedia.map(w => `<button class="chip${saringPipeline.wilayah === w ? ' on' : ''}" data-w="${E(w)}">${E(w)}</button>`).join('')}</div>` : '';

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal"><span class="kd">B ·</span> Pipeline</h1>
    <p class="ket">Perjalanan tiap rujukan dari dirujuk sampai menjadi debitur.
      ${agregat ? 'Peran Anda melihat modul ini pada tingkat <b>agregat</b>: tanpa identitas pelaku.' : `Tenggat kunjungan <b>${d.tenggat} hari</b> (usulan tim, belum ketentuan resmi).`}</p>
    ${pita(d.pita)}
    ${chipWilayah}

    ${agregat ? '' : `
      <h3>Tugas hari ini <span class="sisa">${d.tugas.length} rujukan belum dikunjungi</span></h3>
      ${d.tugas.length ? d.tugas.map(barisTugas).join('') : '<div class="empty">Tidak ada rujukan yang menunggu kunjungan.</div>'}`}

    <h3>Metrik pipeline</h3>
    ${gridMetrik(d.metrik)}
    ${CATATAN_AMBANG}

    ${gFunnel(d.funnel)}
    ${d.keluar ? `<div class="info warn">${d.keluar} rujukan keluar dari pipeline (menolak atau tidak layak).</div>` : ''}

    ${gBatang('Umur tunggu rujukan yang belum dikunjungi', d.histogram, { ket: `Batang merah melewati tenggat ${d.tenggat} hari.` })}

    ${agregat ? '' : `
      <h3>Rujukan mangkrak <span class="sisa">umur &gt; ${d.batasMangkrak} hari, status masih dirujuk</span></h3>
      ${d.mangkrakDaftar.length ? `<div class="tbl"><table>
        <thead><tr><th>Pelaku</th><th>Wilayah</th><th>Unit</th><th>Mantri</th><th class="r">Umur</th></tr></thead>
        <tbody>${d.mangkrakDaftar.map(t => `<tr class="klik" data-r="${E(t.id_rujukan)}"><td>${E(t.nama)}</td><td>${E(t.wilayah)}</td>
          <td>${E(t.unit)}</td><td>${E(t.mantri || '—')}</td><td class="r" style="color:#b91c1c;font-weight:700">${t.umur}</td></tr>`).join('')}</tbody></table></div>`
        : '<div class="info ok">Tidak ada rujukan mangkrak.</div>'}`}

    <h3>Rekap wilayah</h3>
    ${tabelWilayah}

    ${tunggu('Tanggal rekening dibuka, tanggal jadi debitur, dan plafon disetujui',
      'tiga field itu bersumber dari sistem bank', ['tanggal_rekening_dibuka', 'tanggal_jadi_debitur', 'plafon_disetujui'])}
    <p class="sumber">Angka seed di layar ini sudah mengisi tahap rekening dan debitur agar bentuk funnel terlihat; di sistem nyata ketiga field itu baru terisi setelah ada akses data.</p>
  </section>`;

  for (const el of document.querySelectorAll('[data-r]')) el.onclick = () => detailRujukan(el.dataset.r);
  for (const el of document.querySelectorAll('[data-w]')) el.onclick = () => {
    saringPipeline = el.dataset.w ? { wilayah: el.dataset.w } : {};
    layar_pipeline();
  };
}

async function detailRujukan(id) {
  const { isi } = sheet('Rujukan', '<div class="empty">Memuat…</div>');
  const gambar = (d) => {
    const urut = ['dirujuk', 'diterima_unit', 'dikunjungi', 'rekening_dibuka', 'debitur'];
    const kini = urut.indexOf(d.status_pipeline);
    const langkah = urut.map((t, i) => {
      const kunciBank = i >= 3;
      return `<div class="it"><b style="color:${i <= kini ? '#15803d' : '#9ca3af'}">${i <= kini ? '●' : '○'} ${E(t.replace(/_/g, ' '))}</b>
        <span>${kunciBank ? ' — sumber sistem bank' : ''}</span></div>`;
    }).join('');

    isi.innerHTML = `
      <div class="card">${BADGE_CONTOH}
        <div style="font-size:17px;font-weight:700;color:#111827">${E(d.nama_badan_usaha)}</div>
        <div class="small" style="margin-bottom:8px"><span class="bdg">${E(d.lapisan)}</span> ${E(d.kabupaten_kota)} · ${E(d.unit_penerima)}</div>
        <div class="kv"><span class="k">Tahap sekarang</span><span class="v"><b>${E(d.label_tahap)}</b></span></div>
        <div class="kv"><span class="k">Umur rujukan</span><span class="v">${d.hari_sejak_rujukan} hari sejak ${E(tanggalID(d.tanggal_dirujuk))}</span></div>
        <div class="kv"><span class="k">Mantri</span><span class="v">${E(d.nama_mantri_penanggung_jawab || '—')}</span></div>
        <div class="kv"><span class="k">Alamat</span><span class="v">${E(d.alamat)}</span></div>
      </div>

      <h3>Perjalanan</h3><div class="card"><div class="lng">${langkah}</div></div>

      <h3>Ubah tahap</h3>
      <div class="card">
        <div class="row">
          <button class="btn sec sm" data-ke="diterima_unit">Diterima unit</button>
          <button class="btn pri sm" data-ke="dikunjungi">Sudah dikunjungi</button>
          <button class="btn sec sm" data-ke="keluar" data-alasan="menolak">Menolak</button>
          <button class="btn sec sm" data-ke="keluar" data-alasan="tidak_layak">Tidak layak</button>
        </div>
        <p class="sumber" style="margin-bottom:0">Tahap mundur tidak menghapus riwayat — setiap perubahan dicatat sebagai kejadian baru.
          Tahap <b>rekening dibuka</b> dan <b>debitur</b> tidak bisa diisi di sini karena bersumber dari sistem bank.</p>
      </div>

      <h3>Catatan kunjungan</h3>
      <div class="card">
        <label class="lb" for="kHasil">Hasil kunjungan</label>
        <select id="kHasil">
          <option value="bertemu_pemilik">Bertemu pemilik</option>
          <option value="bertemu_pegawai">Bertemu pegawai</option>
          <option value="tutup">Tempat tutup</option>
          <option value="alamat_tidak_ditemukan">Alamat tidak ditemukan</option>
        </select>
        <label class="lb" for="kCat">Catatan</label>
        <textarea id="kCat" placeholder="Apa yang ditemukan di lapangan"></textarea>
        <label class="lb" for="kRis">Catatan risiko (opsional)</label>
        <input id="kRis" type="text" placeholder="mis. stok menipis, penjualan turun">
        <button class="btn pri" id="kSimpan" style="margin-top:12px;width:100%">Simpan kunjungan</button>
      </div>

      ${d.kunjungan.length ? `<h3>Riwayat kunjungan</h3>${d.kunjungan.map(k => `<div class="card" style="padding:10px 12px">
        <b>${E(tanggalID(k.tanggal))}</b> <span class="bdg n">${E(k.hasil_kunjungan.replace(/_/g, ' '))}</span>
        <div class="small">${E(k.catatan || '')}${k.catatan_lapangan_risiko ? ` · <span style="color:#b45309">risiko: ${E(k.catatan_lapangan_risiko)}</span>` : ''}</div>
        <div class="small" style="font-size:11.5px">oleh ${E(k.oleh)}</div></div>`).join('')}` : ''}

      <h3>Riwayat tahap</h3><div class="card"><div class="lng">
        ${d.riwayat.map(r => `<div class="it"><b>${E(r.label)}</b> <span>${E(tanggalID(r.waktu))} · ${E(r.oleh)}${r.catatan ? ' · ' + E(r.catatan) : ''}</span></div>`).join('')}
      </div></div>`;

    for (const b of isi.querySelectorAll('[data-ke]')) b.onclick = async () => {
      b.disabled = true;
      try {
        const baru = await api('ubahTahap', id, b.dataset.ke, b.dataset.alasan || null);
        toast('Tahap diperbarui'); gambar(baru); layar_pipeline();
      } catch (e) { toast(e.message, true); b.disabled = false; }
    };
    isi.querySelector('#kSimpan').onclick = async (ev) => {
      ev.target.disabled = true;
      try {
        const baru = await api('tambahKunjungan', id, {
          hasil: isi.querySelector('#kHasil').value,
          catatan: isi.querySelector('#kCat').value.trim(),
          risiko: isi.querySelector('#kRis').value.trim(),
        });
        toast('Kunjungan tercatat'); gambar(baru); layar_pipeline();
      } catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
  };
  try { gambar(await api('rujukanDetail', id)); }
  catch (e) { isi.innerHTML = `<div class="info warn">${E(e.message)}</div>`; }
}
