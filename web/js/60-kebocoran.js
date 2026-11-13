/* Layar D · Kebocoran — strukturnya siap, angkanya menunggu akses data. Arsir di layar ini memang pesannya. */
'use strict';

async function layar_kebocoran() {
  const d = await api('kebocoran');

  const tangga = `<div class="gfk"><div class="jd">Tangga alat transaksi per lapisan</div>
    <div class="rantai" style="margin-bottom:0">${d.tangga.map(t => `
      <div class="lap ${t.lapisan}">
        <span class="kd">${E(t.kode)}</span>
        <span class="nm"><b>${E(t.nama)}</b><small>${E(t.ket)} · ${E(t.kantor)}</small></span>
        <span class="row" style="flex:none;gap:4px">${t.alat.map(a => `<span class="bdg s">${E(a)}</span>`).join('')}</span>
        <span class="jml">${angka(t.jumlah_pelaku)}</span>
      </div>`).join('')}</div>
    <div class="legenda">Jumlah di kanan adalah pelaku terpetakan dalam lingkup Anda <b style="color:#8a6a10">[contoh]</b>. Alat transaksi adalah rancangan kanal, bukan pemakaian terukur.</div></div>`;

  $('#isi').innerHTML = `<section class="tab">
    <h1 class="hal"><span class="kd">D ·</span> Kebocoran</h1>
    <p class="ket">Berapa bagian transaksi rantai yang benar-benar lewat kanal BRI di tiap lapisan.
      Modul ini <b>paling banyak arsirnya</b>, dan itu memang temuannya: angkanya belum bisa dihitung oleh siapa pun.</p>
    ${pita(d.pita)}

    <div class="info warn">Seluruh nilai transaksi di layar ini belum punya sumber. Tidak ada angka yang ditebak atau diperkirakan.</div>

    ${tangga}

    <h3>Porsi kanal BRI per lapisan</h3>
    ${tunggu('porsi_kanal_bri = Σ transaksi lewat BRI ÷ Σ transaksi total rantai', 'kedua sisi rumus belum tersedia', d.alasanTunggu)}

    <h3>Tren porsi 6 bulan</h3>
    ${tunggu('tren_porsi = porsi bulan ini − porsi 3 bulan lalu', 'butuh deret transaksi bulanan yang belum ada')}

    <h3>Konteks dana murah</h3>
    ${tunggu('Saldo mengendap per lapisan', 'bersumber dari sistem bank')}

    <h3>Yang dibutuhkan agar layar ini hidup</h3>
    <div class="card">
      <div class="kv"><span class="k">Dari sistem bank</span><span class="v">nilai transaksi lewat BRI dan saldo mengendap per pelaku per bulan</span></div>
      <div class="kv"><span class="k">Dari principal</span><span class="v">nilai penjualan per distributor per bulan — butuh kesepakatan pertukaran data</span></div>
      <div class="kv"><span class="k">Batas</span><span class="v">nilai transaksi per pelaku tidak boleh dibuka kepada principal (kerahasiaan nasabah)</span></div>
    </div>
    <p class="sumber">Pertanyaan terbuka nomor 4 di brief: apakah principal bersedia membuka angka penjualan per distributor. Tanpa itu, porsi kebocoran tidak bisa dihitung.</p>
  </section>`;
}
