/* Layar masuk dengan PIN. Daftar PIN ditampilkan karena ini prototipe lokal berisi data contoh. */
'use strict';

async function layarMasuk() {
  $('#login').classList.remove('hidden');
  $('#fLogin').onsubmit = async (e) => {
    e.preventDefault();
    const pin = $('#pin').value.trim();
    if (!pin) return toast('Isi PIN dulu', true);
    $('#btnMasuk').disabled = true;
    try {
      const h = await api('masuk', pin);
      S.token = h.token; S.saya = h.saya;
      localStorage.setItem('dpp_token', h.token);
      pasangApp();
    } catch (err) { toast(err.message, true); $('#pin').value = ''; }
    finally { $('#btnMasuk').disabled = false; }
  };
  try {
    const daftar = await api('daftarPin');
    $('#pinList').innerHTML = '<b>PIN contoh — klik untuk mengisi</b>' + daftar.map(p =>
      `<button type="button" class="pr" data-pin="${E(p.pin)}"><code>${E(p.pin)}</code>
        <span style="color:#111827;font-weight:600;margin-left:0">${E(p.peran)}</span>
        <span>${E(p.nama)}</span></button>`).join('');
    for (const b of $('#pinList').querySelectorAll('[data-pin]'))
      b.onclick = () => { $('#pin').value = b.dataset.pin; $('#fLogin').requestSubmit(); };
  } catch {
    // Di luar localhost daftar PIN memang tidak dikirim server.
    $('#pinList').innerHTML = '';
  }
}
