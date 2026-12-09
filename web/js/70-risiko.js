/* Layar E · Risiko — sinyal per lapisan, tekanan dari luar, indeks berantai. */
'use strict';

let pantauSemua = false;
let slikSemua = false;
async function layar_risiko() {
  const d = await api('risiko');

  const komponen = `<div class="card">
    ${d.komponen.map(k => `<div class="kv">
      <span class="k">${E(k.nama)} <span class="bdg n">bobot ${k.bobot}</span></span>
      <span class="v">${k.nilai === null
        ? `<span style="color:var(--samar)">belum ada datanya · ${E(k.sumber)}</span>`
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
      <thead><tr><th>Usaha</th><th>Catatan tim Risk</th><th>Dicatat</th><th>Ditangani</th>${d.bolehCatat ? '<th></th>' : ''}</tr></thead>
      <tbody>${tampilPantau.map(s => `<tr class="klik" tabindex="0" data-p="${E(s.id_pelaku)}"><td><b>${E(s.nama)}</b><span class="sub">${E(s.kode_lapisan || s.lapisan)}</span></td>
        <td><b>${E(s.label)}</b>${s.keterangan ? `<span class="sub">${E(s.keterangan)}</span>` : ''}</td>
        <td>${E(tanggalID(s.sejak))}${s.oleh ? `<span class="sub">${E(s.oleh)}</span>` : ''}</td><td>${E(s.kantor || '—')}</td>
        ${d.bolehCatat ? `<td><button class="tautan" type="button" data-cabut="${s.id}">Cabut</button></td>` : ''}</tr>`).join('')}</tbody></table></div>
      ${d.daftarPantau.length > 10 ? `<button class="btn sec" id="pSemua" style="margin-top:8px">${pantauSemua ? 'Tampilkan 10 saja' : `Tampilkan semua (${d.daftarPantau.length})`}</button>` : ''}`
    : '<div class="info ok">Belum ada catatan tim Risk untuk usaha di wilayah Anda.</div>') : '';

  /* Catatan risiko per nasabah, hanya oleh tim Risk (mentoring 4, 9 Des 2026): sumbernya data nasabah
     akhir bulan. Mantri dan RM tidak menulis di sini karena menilai nasabahnya sendiri. */
  const formCatat = d.bolehCatat ? `<details class="lk-rinci" id="rkCatat"><summary>Catat risiko satu nasabah</summary>
      <p class="sumber">Hanya tim Risk. Sumbernya data nasabah akhir bulan (sudah bayar angsuran atau belum) atau informasi lain yang sampai ke tim Risk. Petugas lapangan hanya melihat tanda "perlu hati-hati".</p>
      <label class="rk-lb" for="rkCari">Nama usaha</label>
      <input type="search" id="rkCari" class="rk-in" placeholder="Ketik minimal 2 huruf" autocomplete="off">
      <div id="rkHasilCari"></div>
      <div id="rkIsi" hidden>
        <p class="rk-pilihan">Usaha: <b id="rkNama"></b></p>
        <div class="rk-lb">Jenis catatan</div>
        <div class="hk-alasan">${Object.entries(d.jenisRisiko).map(([k, l]) => `<button type="button" class="chip" data-jenis="${E(k)}">${E(l)}</button>`).join('')}</div>
        <label class="rk-lb" for="rkKet">Keterangan <span class="sisa">wajib untuk Lainnya</span></label>
        <input type="text" id="rkKet" class="rk-in" maxlength="200" placeholder="Misalnya: angsuran November belum dibayar">
        <button class="btn pri" type="button" id="rkSimpan" style="margin-top:10px">Simpan catatan</button>
      </div></details>` : '';


  /* Riwayat telat bayar (keputusan Rafi 18 Nov 2026, pengganti kolektibilitas): kelompok hari telat,
     lalu usaha yang telat dengan tanda bila memburuk dari bulan lalu. JARI tidak tersambung ke sistem
     inti; datanya dari berkas yang diunggah pengelola risiko. */
  const s = d.telat;
  const maksT = Math.max(1, ...s.perKelompok.map(k => k.jumlah));
  const nadaT = (i) => i === 0 ? 'ok' : i === 1 ? 'warn' : 'bad';
  const tampilSlik = s.daftar ? (slikSemua ? s.daftar : s.daftar.slice(0, 10)) : [];
  const bulanID = (p) => p ? new Date(p + '-01').toLocaleDateString('id-ID', { month: 'long', year: 'numeric' }) : '—';
  const blokSlik = `<p class="sumber" style="margin-top:-4px">Berapa hari tiap usaha terlambat membayar pinjamannya, periode ${E(bulanID(s.periode))}.
      ${angka(s.punyaPinjaman)} dari ${angka(s.totalUsaha)} usaha di rantai ini punya pinjaman tercatat${s.memburuk ? `; ${angka(s.memburuk)} memburuk dari ${E(bulanID(s.periodeLalu))}` : ''}.</p>
    <div class="slik-kol">${s.perKelompok.map((k, i) => `<div class="slik-baris">
      <span class="slik-lb"><b>${E(k.label)}</b></span>
      <span class="slik-bt"><i class="${nadaT(i)}" style="width:${k.jumlah ? Math.max(2, k.jumlah / maksT * 100) : 0}%"></i></span>
      <span class="slik-n">${angka(k.jumlah)}</span></div>`).join('')}</div>
    ${s.daftar ? (s.daftar.length ? `<div class="tbl" style="margin-top:12px"><table>
      <thead><tr><th>Usaha</th><th>Telat bayar</th><th class="r">Sisa pinjaman</th><th>Ditangani</th></tr></thead>
      <tbody>${tampilSlik.map(x => `<tr class="klik" tabindex="0" data-p="${E(x.id_pelaku)}"><td><b>${E(x.nama)}</b><span class="sub">${E(x.kode_lapisan || '')} · ${E(x.wilayah.replace(/^Kabupaten /, 'Kab. '))}</span></td>
        <td><span class="bdg ${x.hari > 30 ? 'b' : 'w'}">${angka(x.hari)} hari</span>${x.memburuk ? `<span class="sub" style="color:var(--bad)">memburuk dari ${x.hariLalu ? angka(x.hariLalu) + ' hari' : 'tepat waktu'}</span>` : ''}</td>
        <td class="r">${rpS(x.sisa)}</td><td>${E(x.kantor || '—')}</td></tr>`).join('')}</tbody></table></div>
      ${s.daftar.length > 10 ? `<button class="btn sec" id="slikSemua" style="margin-top:8px">${slikSemua ? 'Tampilkan 10 saja' : `Tampilkan semua (${s.daftar.length})`}</button>` : ''}`
      : '<div class="info ok">Semua pinjaman yang tercatat dibayar tepat waktu.</div>') : ''}
    <p class="sumber">Data diunggah berkala oleh pengelola risiko${s.diunggah ? `, terakhir ${E(tanggalID(s.diunggah))}` : ''}. JARI tidak tersambung ke sistem inti bank.</p>
    ${d.bolehUnggah ? `<details class="lk-rinci"><summary>Unggah riwayat telat bayar</summary>
      <p class="sumber">Berkas CSV dari laporan internal: kolom <b>nama_usaha</b>, <b>kabupaten_kota</b>, <b>hari_telat</b>, <b>sisa_pinjaman</b>. Usaha dicocokkan lewat nama dan kabupatennya.</p>
      <div class="tb-baris"><input type="month" id="tbPeriode" value="${E(new Date().toISOString().slice(0, 7))}">
        <button class="btn sec" id="tbPilihTelat">Pilih berkas CSV</button></div>
      <input type="file" id="tbBerkasTelat" accept=".csv,text/csv" hidden>
      <div id="tbHasilTelat"></div></details>` : ''}`;

  /* Kebocoran digabung ke sini (audit 16 Nov 2026). Hanya peran yang boleh melihatnya. */
  let bocor = null;
  if (S.saya.akses.D !== 'tidak') { try { bocor = await api('kebocoran'); } catch {} }

  /* Audit 16 Nov 2026: layar ini dulu dibuka dengan meteran besar yang kosong dan rumus
     "eksposur L1 ÷ total eksposur rantai". Sekarang yang perlu ditindaklanjuti di atas,
     yang belum bisa dihitung ditulis dalam kalimat, rinciannya dilipat. */
  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal">Risiko ${E(d.rantai.nama)}</h1>
    ${caraBaca('risiko', [
      'Paling atas: usaha yang punya catatan dari tim Risk, misalnya kualitas kreditnya memburuk, kolektibilitas DPK atau KL, indikasi fraud, atau percaloan. Catatan ini hanya ditulis tim Risk, bukan Mantri atau RM.',
      'Lalu riwayat telat bayar tiap usaha yang punya pinjaman, dan empat angka ekonomi dari Bank Indonesia dan BPS. Angka ekonomi itu satu-satunya angka sungguhan di aplikasi.',
      'Paling bawah: hal yang belum bisa dihitung karena datanya ada di sistem bank, ditulis apa adanya.',
    ])}
    <div class="kepala"><p class="ins">${E(d.insight)}</p></div>

    ${d.daftarPantau ? `<h3>Perlu diwaspadai <span class="sisa">${d.daftarPantau.length} catatan tim Risk</span></h3>${formCatat}${pantau}` : ''}

    <h3>Riwayat telat bayar <span class="sisa">angka contoh${s.periode ? ' · ' + E(bulanID(s.periode)) : ''}</span></h3>
    ${blokSlik}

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
      <h3>Catatan tim Risk per tingkat jaringan</h3>
      ${sinyalLapisan}
    </details>
  </section>`;
  for (const tr of document.querySelectorAll('tr[data-p]')) tr.onclick = (ev) => { if (!ev.target.closest('[data-cabut]')) kartuPelaku(tr.dataset.p); };
  for (const b of document.querySelectorAll('[data-cabut]')) b.onclick = async (ev) => {
    ev.stopPropagation();
    if (!confirm('Cabut catatan risiko ini?')) return;
    try { await api('cabutRisiko', +b.dataset.cabut); toast('Catatan dicabut'); layar_risiko(); } catch (e) { toast(e.message, true); }
  };
  if ($('#rkCatat')) {
    const st = { id: null, jenis: null };
    let tunda = null;
    $('#rkCari').oninput = () => {
      clearTimeout(tunda);
      tunda = setTimeout(async () => {
        const h = await api('cariUsahaRisiko', $('#rkCari').value).catch(() => []);
        $('#rkHasilCari').innerHTML = h.length ? `<div class="rk-daftar">${h.map(x => `<button type="button" data-pilih="${E(x.id)}" data-nama="${E(x.nama)}">
          <b>${E(x.nama)}</b><span>${E(x.wilayah.replace(/^Kabupaten /, 'Kab. '))}</span></button>`).join('')}</div>`
          : $('#rkCari').value.trim().length >= 2 ? '<p class="sumber">Tidak ada usaha dengan nama itu di rantai ini dalam cabang Anda.</p>' : '';
        for (const b of document.querySelectorAll('[data-pilih]')) b.onclick = () => {
          st.id = b.dataset.pilih; $('#rkNama').textContent = b.dataset.nama; $('#rkIsi').hidden = false; $('#rkHasilCari').innerHTML = '';
        };
      }, 250);
    };
    for (const b of document.querySelectorAll('[data-jenis]')) b.onclick = () => {
      st.jenis = b.dataset.jenis;
      for (const c of document.querySelectorAll('[data-jenis]')) c.classList.toggle('on', c === b);
    };
    $('#rkSimpan').onclick = async (ev) => {
      if (!st.id) return toast('Pilih usahanya dulu', true);
      if (!st.jenis) return toast('Pilih jenis catatannya', true);
      ev.target.disabled = true;
      try { await api('catatRisiko', st.id, st.jenis, $('#rkKet').value); toast('Catatan risiko tersimpan'); layar_risiko(); }
      catch (e) { toast(e.message, true); ev.target.disabled = false; }
    };
  }
  const ps = $('#pSemua');
  if (ps) ps.onclick = () => { pantauSemua = !pantauSemua; layar_risiko(); };
  const ss = $('#slikSemua');
  if (ss) ss.onclick = () => { slikSemua = !slikSemua; layar_risiko(); };

  /* Unggah berkas telat bayar: pratinjau dulu, lalu simpan. */
  const pilih = $('#tbPilihTelat');
  if (pilih) {
    let baris = null;
    pilih.onclick = () => $('#tbBerkasTelat').click();
    const periksa = async (simpan) => {
      const w = $('#tbHasilTelat');
      try {
        const h = await api('unggahTelatBayar', $('#tbPeriode').value, baris, simpan);
        if (simpan) { toast(`${angka(h.cocok)} usaha tersimpan untuk ${bulanID(h.periode)}`); return layar_risiko(); }
        w.innerHTML = `<div class="info ${h.jumlahTidak ? 'warn' : 'ok'}">${angka(h.cocok)} usaha cocok (${angka(h.telat)} telat bayar)${h.jumlahTidak ? `, ${angka(h.jumlahTidak)} baris tidak ditemukan` : ''}.</div>
          ${h.tidak.length ? `<div class="tbl"><table><tbody>${h.tidak.slice(0, 20).map(t => `<tr><td class="r">${t.no}</td><td>${E(t.nama)}</td><td>${E(t.alasan)}</td></tr>`).join('')}</tbody></table></div>` : ''}
          <button class="btn pri" id="tbSimpanTelat"${h.cocok ? '' : ' disabled'}>Simpan ${angka(h.cocok)} usaha</button>`;
        $('#tbSimpanTelat').onclick = () => periksa(true);
      } catch (e) { w.innerHTML = `<div class="info warn">${E(e.message)}</div>`; }
    };
    $('#tbBerkasTelat').onchange = async (e) => {
      const f = e.target.files && e.target.files[0];
      if (!f) return;
      const teks = (await f.text()).replace(/^﻿/, '');
      const garis = teks.split(/\r?\n/).filter(x => x.trim());
      const pemisah = (garis[0].match(/;/g) || []).length >= (garis[0].match(/,/g) || []).length ? ';' : ',';
      const judul = garis[0].split(pemisah).map(j => j.trim().toLowerCase().replace(/[^a-z]+/g, '_'));
      const ambil = (b, ...kunci) => { for (const k of kunci) { const i = judul.indexOf(k); if (i >= 0) return (b[i] || '').trim(); } return ''; };
      baris = garis.slice(1).map(g => g.split(pemisah)).map(b => ({ nama: ambil(b, 'nama_usaha', 'nama'), kabupaten_kota: ambil(b, 'kabupaten_kota', 'kabupaten', 'kota'),
        hari_telat: ambil(b, 'hari_telat', 'telat'), sisa_pinjaman: ambil(b, 'sisa_pinjaman', 'sisa') }));
      e.target.value = '';
      periksa(false);
    };
  }
}
