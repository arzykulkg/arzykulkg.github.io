{
/* Apps Script web uygulaması adresi (Dağıt → Web uygulaması URL'si) */
const API_DEFAULT = 'https://script.google.com/macros/s/AKfycbxIFplKiwd75U4CB9PzhGaPjSs2fsoRwn3wYnmqmhjh6CpwlbLWK521vQK8lpAmTms8BA/exec';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad = n => String(n).padStart(2, '0');
const key = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const fmt = n => Math.round(n * 10) / 10;
const GUN = ['Pzt','Sal','Çar','Per','Cum','Cmt','Paz'];
const ls = { get(k){try{return localStorage.getItem(k)}catch(e){return null}}, set(k,v){try{localStorage.setItem(k,v)}catch(e){}}, del(k){try{localStorage.removeItem(k)}catch(e){}} };

const urlApi = new URLSearchParams(location.search).get('api');
if (urlApi && urlApi.startsWith('https://script.google.com/')) ls.set('cetele_api', urlApi);
const API = API_DEFAULT || ls.get('cetele_api') || '';

let ayar = [], me = { kod: '', ad: '', rol: '', g: {} }, cur = key(new Date()), all = null;

async function call(islem, ek = {}) {
  if (!API) throw new Error('Sunucu adresi ayarlanmamış');
  const r = await fetch(API, { method: 'POST', body: JSON.stringify({ islem, kod: me.kod, ...ek }) });
  const j = await r.json();
  if (!j.ok) throw new Error(j.hata || 'Hata');
  return j;
}

const items = () => [...ayar.filter(i => i.req), ...ayar.filter(i => !i.req)];
const dayPts = day => items().reduce((s, i) => s + (+(day?.[i.k]) || 0) * i.puan, 0);
const monday = d => { const x = new Date(d); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
function range(g, from, to) { const r = { pts: 0, by: {} }; for (const [k, v] of Object.entries(g || {})) { const d = parse(k); if (d >= from && d <= to) { r.pts += dayPts(v); for (const i of items()) r.by[i.k] = (r.by[i.k] || 0) + (+(v[i.k]) || 0); } } return r; }
function periods(g, ref) { const d = parse(ref), m0 = monday(d), m6 = new Date(m0); m6.setDate(m0.getDate() + 6);
  return { gun: dayPts(g?.[ref]), hafta: range(g, m0, m6), ay: range(g, new Date(d.getFullYear(), d.getMonth(), 1), new Date(d.getFullYear(), d.getMonth() + 1, 0)), yil: range(g, new Date(d.getFullYear(), 0, 1), new Date(d.getFullYear(), 11, 31)), m0 }; }
function reqPct(by) { const r = items().filter(i => i.req); if (!r.length) return 0; return Math.round(r.reduce((s, i) => s + Math.min(1, (by[i.k] || 0) / (i.hedef || 1)), 0) / r.length * 100); }

/* ---------- Giriş ---------- */
async function login(kod) {
  me.kod = kod.trim().toUpperCase();
  $('girisHata').textContent = '';
  $('girisBtn').disabled = true; $('girisBtn').textContent = 'Giriliyor…';
  try {
    const j = await call('giris');
    ayar = j.ayar; me = { kod: me.kod, ad: j.ad, rol: j.rol, g: { ...j.kayit, ...pending() } };
    ls.set('cetele_kod', me.kod);
    $('giris').hidden = true; $('app').hidden = false;
    $('tabAdmin').hidden = me.rol !== 'yönetici';
    $('ad').value = me.ad || '';
    renderRows(); renderOzet(); flushPending();
    if (me.rol === 'yönetici') loadAdmin();
  } catch (e) {
    $('girisHata').textContent = e.message === 'Kod bulunamadı' ? 'Bu kod bulunamadı. Kodu kontrol edin.' : 'Bağlanılamadı: ' + e.message;
    ls.del('cetele_kod');
  }
  $('girisBtn').disabled = false; $('girisBtn').textContent = 'Giriş';
}
$('girisForm').addEventListener('submit', e => { e.preventDefault(); const k = $('kod').value; if (k.trim()) login(k); });
$('cikis').onclick = () => { ls.del('cetele_kod'); location.reload(); };

/* ---------- Günlük giriş ---------- */
function renderRows() {
  const day = me.g[cur] || {};
  $('rows').innerHTML = items().map(i => { const v = +(day[i.k]) || 0;
    const ctl = i.check ? `<button class="chk" data-k="${esc(i.k)}" aria-pressed="${v > 0}" aria-label="${esc(i.ad)}">${v > 0 ? '✓' : ''}</button>`
      : `<div class="step"><button class="btn" data-k="${esc(i.k)}" data-d="-1" aria-label="Azalt">−</button><input inputmode="decimal" data-k="${esc(i.k)}" value="${v || ''}" placeholder="0" aria-label="${esc(i.ad)}"><button class="btn" data-k="${esc(i.k)}" data-d="1" aria-label="Artır">+</button></div>`;
    return `<li class="row ${i.req ? 'req' : 'opt'}"><span class="dot"></span><span class="lbl"><b>${esc(i.ad)}</b><span class="tag">${i.req ? 'zorunlu' : 'nafile'}</span><small>${esc(i.birim)} • ${fmt(i.puan)} puan • haftalık hedef ${fmt(i.hedef)}</small></span>${ctl}<span class="pts">${fmt(v * i.puan)}</span></li>`; }).join('');
  $('gunTop').textContent = fmt(dayPts(day));
  $('tarih').value = cur;
}
function setVal(k, v) {
  v = Math.max(0, +v || 0);
  const day = { ...(me.g[cur] || {}) }; if (v) day[k] = v; else delete day[k];
  me.g = { ...me.g, [cur]: day };
  renderRows(); renderOzet(); queue(cur);
}
$('rows').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const k = b.dataset.k, v = +(me.g[cur]?.[k]) || 0;
  if (b.classList.contains('chk')) setVal(k, v ? 0 : 1); else setVal(k, v + (+b.dataset.d) * (k === 'zikir' ? 33 : 1)); });
$('rows').addEventListener('change', e => { if (e.target.matches('input')) setVal(e.target.dataset.k, String(e.target.value).replace(',', '.')); });
$('tarih').addEventListener('change', e => { if (e.target.value) { cur = e.target.value; renderRows(); renderOzet(); } });
const shift = n => { const d = parse(cur); d.setDate(d.getDate() + n); cur = key(d); renderRows(); renderOzet(); };
$('prev').onclick = () => shift(-1); $('next').onclick = () => shift(1);
let adT; $('ad').addEventListener('input', e => { clearTimeout(adT); adT = setTimeout(async () => { const a = e.target.value.trim(); if (!a || a === me.ad) return; try { await call('adDegistir', { ad: a }); me.ad = a; } catch (x) {} }, 900); });

/* ---------- Kaydetme (bekleyenler cihazda tutulur) ---------- */
const pending = () => { try { return JSON.parse(ls.get('cetele_bekleyen_' + me.kod) || '{}'); } catch (e) { return {}; } };
const setPending = p => ls.set('cetele_bekleyen_' + me.kod, JSON.stringify(p));
let t, busy = false;
function queue(tarih) { const p = pending(); p[tarih] = me.g[tarih] || {}; setPending(p); $('save').textContent = '• kaydediliyor…'; clearTimeout(t); t = setTimeout(flushPending, 800); }
async function flushPending() {
  if (busy) return; const p = pending(); const ks = Object.keys(p); if (!ks.length) return;
  busy = true;
  try {
    for (const tarih of ks) { await call('kaydet', { tarih, deger: p[tarih] }); const q = pending(); if (JSON.stringify(q[tarih]) === JSON.stringify(p[tarih])) { delete q[tarih]; setPending(q); } }
    $('save').textContent = '• kaydedildi';
  } catch (e) { $('save').textContent = '• internet yok, sonra kaydedilecek'; setTimeout(flushPending, 15000); }
  busy = false;
  if (Object.keys(pending()).length) setTimeout(flushPending, 1000);
}
addEventListener('online', flushPending);

/* ---------- Özet ---------- */
const cardsHTML = p => [['Bugün', p.gun], ['Bu hafta', p.hafta.pts], ['Bu ay', p.ay.pts], ['Bu yıl', p.yil.pts]].map(([a, b]) => `<div class="card"><span>${a}</span><b>${fmt(b)}</b></div>`).join('');
const progHTML = by => items().map(i => { const v = by[i.k] || 0, pc = Math.min(100, v / (i.hedef || 1) * 100);
  return `<div class="prog ${i.req ? 'req' : 'opt'}"><span>${esc(i.ad)}</span><div class="track"><div class="fill" style="width:${pc}%"></div></div><span class="num">${fmt(v)} / ${fmt(i.hedef)} ${esc(i.birim)}</span></div>`; }).join('');
function renderOzet() {
  const p = periods(me.g, cur);
  $('cards').innerHTML = cardsHTML(p); $('prog').innerHTML = progHTML(p.hafta.by);
  const hedef = items().reduce((s, i) => s + i.hedef * i.puan, 0);
  $('ozetBaslik').textContent = `Haftalık puan: ${fmt(p.hafta.pts)} / ${fmt(hedef)} • zorunlu %${reqPct(p.hafta.by)}`;
  $('week').innerHTML = GUN.map((g, n) => { const d = new Date(p.m0); d.setDate(p.m0.getDate() + n); const k = key(d); return `<div class="wd${k === cur ? ' on' : ''}">${g}<b>${fmt(dayPts(me.g[k]))}</b></div>`; }).join('');
}

/* ---------- Sekmeler ---------- */
document.querySelector('.tabs').addEventListener('click', e => { const b = e.target.closest('.tab'); if (!b) return;
  for (const x of document.querySelectorAll('.tab')) x.setAttribute('aria-selected', x === b);
  for (const v of ['gun', 'ozet', 'admin']) $('v-' + v).hidden = v !== b.dataset.v;
  if (b.dataset.v === 'admin') loadAdmin(); });

/* ---------- Yönetici ---------- */
async function loadAdmin() {
  $('adminDurum').textContent = 'Yükleniyor…';
  try { all = await call('hepsi'); $('adminDurum').textContent = ''; renderAdmin(); renderAyar(); }
  catch (e) { $('adminDurum').textContent = 'Yüklenemedi: ' + e.message; }
}
function renderAdmin() {
  const today = key(new Date());
  const rows = all.kisiler.map(k => ({ ...k, p: periods(all.kayitlar[k.kod] || {}, today) })).sort((a, b) => b.p.hafta.pts - a.p.hafta.pts);
  $('liste').innerHTML = rows.map(r => `<tr data-kod="${esc(r.kod)}"><td>${esc(r.ad)}${r.rol === 'yönetici' ? ' <small class="num">(yönetici)</small>' : ''}</td><td><code>${esc(r.kod)}</code></td><td class="r">${fmt(r.p.gun)}</td><td class="r">${fmt(r.p.hafta.pts)}</td><td class="r">%${reqPct(r.p.hafta.by)}</td><td class="r">${fmt(r.p.ay.pts)}</td><td class="r">${fmt(r.p.yil.pts)}</td></tr>`).join('') || '<tr><td colspan="7">Henüz kimse yok.</td></tr>';
}
$('liste').addEventListener('click', e => { const tr = e.target.closest('tr[data-kod]'); if (!tr) return; const k = all.kisiler.find(x => x.kod === tr.dataset.kod); if (!k) return;
  const p = periods(all.kayitlar[k.kod] || {}, key(new Date()));
  $('detayAd').textContent = k.ad + ' — bu hafta'; $('dCards').innerHTML = cardsHTML(p); $('dProg').innerHTML = progHTML(p.hafta.by);
  $('silBtn').dataset.kod = k.kod; $('silBtn').hidden = k.rol === 'yönetici'; $('silOnay').hidden = true;
  $('detay').hidden = false; $('detay').scrollIntoView({ behavior: 'smooth' }); });
$('silBtn').onclick = () => { $('silOnay').hidden = false; };
$('silEvet').onclick = async () => { try { await call('kisiSil', { hedef: $('silBtn').dataset.kod }); $('detay').hidden = true; loadAdmin(); } catch (e) { $('adminDurum').textContent = e.message; } };
$('silHayir').onclick = () => { $('silOnay').hidden = true; };
$('ekleForm').addEventListener('submit', async e => { e.preventDefault(); const ad = $('yeniAd').value.trim(); if (!ad) return;
  try { const j = await call('kisiEkle', { ad, rol: $('yeniYon').checked ? 'yönetici' : 'üye' }); $('yeniAd').value = ''; $('yeniYon').checked = false;
    const link = location.origin + location.pathname;
    $('yeniKod').hidden = false;
    $('yeniKodMetin').textContent = `${j.ad}${j.rol === 'yönetici' ? ' (yönetici)' : ''} — kod: ${j.kod}\nGiriş: ${link}`;
    loadAdmin(); } catch (x) { $('adminDurum').textContent = x.message; } });
$('kopyala').onclick = async () => { try { await navigator.clipboard.writeText($('yeniKodMetin').textContent); $('kopyala').textContent = 'Kopyalandı ✓'; } catch (e) {} };
function renderAyar() { $('ayarlar').innerHTML = items().map(i => `<div class="set"><span><b style="color:var(--${i.req ? 'red' : 'green'})">${esc(i.ad)}</b> <span class="num">(${esc(i.birim)})</span></span><input inputmode="decimal" data-k="${esc(i.k)}" data-f="puan" value="${i.puan}" aria-label="${esc(i.ad)} puan"><input inputmode="decimal" data-k="${esc(i.k)}" data-f="hedef" value="${i.hedef}" aria-label="${esc(i.ad)} hedef"></div>`).join(''); }
$('ayarKaydet').onclick = async () => { const o = {}; for (const inp of $('ayarlar').querySelectorAll('input')) { const v = +String(inp.value).replace(',', '.'); if (v >= 0) (o[inp.dataset.k] ??= {})[inp.dataset.f] = v; }
  try { const j = await call('ayarKaydet', { ayar: o }); ayar = j.ayar; renderRows(); renderOzet(); renderAdmin(); $('ayarDurum').textContent = 'Kaydedildi'; } catch (e) { $('ayarDurum').textContent = 'Kaydedilemedi'; } };

/* ---------- Başlat ---------- */
if (!API) { $('girisHata').textContent = 'Sunucu adresi henüz ayarlanmadı.'; }
const saved = ls.get('cetele_kod');
if (saved && API) { $('kod').value = saved; login(saved); }
}
